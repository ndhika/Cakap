<?php

namespace App\Console\Commands;

use App\Support\RetentionPolicy;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use PDO;
use RuntimeException;

/**
 * Ekspor & pemulihan arsip basis data terenkripsi AES-256-GCM (REQ-N09, RPO <= 24 jam).
 * Menyimpan berkas terenkripsi ke storage/app/backups/ (sudah di-ignore oleh Git).
 */
class BackupEncryptedDatabase extends Command
{
    private const MAGIC_HEADER = 'CKP1';
    private const CIPHER = 'aes-256-gcm';

    /** @var array<int, string> */
    public const DOMAIN_TABLES = [
        'posyandu',
        'pengguna',
        'wali',
        'balita',
        'persetujuan_wali',
        'penimbangan',
        'status_gizi',
        'rujukan',
        'tindak_lanjut',
        'standar_antropometri',
        'jejak_audit',
    ];

    protected $signature = 'cakap:backup
        {--source= : Path berkas SQLite sumber (opsional, bawaan koneksi aktif)}
        {--output= : Path berkas output .enc kustom (opsional)}
        {--restore= : Path berkas arsip .enc untuk diuji pemulihannya}
        {--target= : Path berkas SQLite kosong tujuan saat menjalankan --restore}';

    protected $description = 'Membuat arsip backup basis data terenkripsi AES-256-GCM atau memverifikasi pemulihan ke database kosong (REQ-N09).';

    public function handle(): int
    {
        try {
            RetentionPolicy::validateMonths();
        } catch (\InvalidArgumentException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $restorePath = $this->option('restore');
        if (is_string($restorePath) && $restorePath !== '') {
            return $this->handleRestore($restorePath);
        }

        return $this->handleBackup();
    }

    private function handleBackup(): int
    {
        $connectionName = (string) config('database.default', 'sqlite');
        $driver = (string) config("database.connections.{$connectionName}.driver", 'sqlite');

        try {
            $rawDump = match ($driver) {
                'sqlite' => $this->dumpSqlite($connectionName),
                'mysql', 'mariadb' => $this->dumpMysql($connectionName),
                default => throw new RuntimeException("Driver basis data '{$driver}' belum didukung untuk backup."),
            };

            $compressed = gzencode($rawDump, 6);
            if ($compressed === false) {
                throw new RuntimeException('Gagal mengompresi dump basis data.');
            }

            $envelope = self::MAGIC_HEADER . $this->encryptBytes($compressed);

            $outputOption = $this->option('output');
            if (is_string($outputOption) && $outputOption !== '') {
                $targetPath = $outputOption;
                $dir = dirname($targetPath);
            } else {
                $dir = (string) config('cakap.backup.directory', storage_path('app/backups'));
                $filename = 'cakap_' . now('Asia/Jakarta')->format('Ymd_His') . '.enc';
                $targetPath = rtrim($dir, '\\/') . DIRECTORY_SEPARATOR . $filename;
            }

            if (! is_dir($dir) && ! mkdir($dir, 0750, true) && ! is_dir($dir)) {
                throw new RuntimeException("Gagal membuat direktori backup: {$dir}");
            }

            if (file_put_contents($targetPath, $envelope, LOCK_EX) === false) {
                throw new RuntimeException("Gagal menulis arsip backup ke: {$targetPath}");
            }

            $displayPath = $this->relativeDisplayPath($targetPath);
            $this->info("Backup terenkripsi dibuat: {$displayPath}");

            return self::SUCCESS;
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }
    }

    private function handleRestore(string $archivePath): int
    {
        if (! is_file($archivePath)) {
            $this->error("Berkas arsip backup tidak ditemukan: {$archivePath}");

            return self::FAILURE;
        }

        $targetPath = (string) ($this->option('target') ?? '');
        if ($targetPath === '') {
            $this->error('Opsi --target=<path_sqlite_tujuan> wajib diisi saat menjalankan --restore.');

            return self::FAILURE;
        }

        try {
            $blob = file_get_contents($archivePath);
            if ($blob === false || strlen($blob) <= 32 || substr($blob, 0, 4) !== self::MAGIC_HEADER) {
                throw new RuntimeException('Format arsip backup tidak valid atau rusak.');
            }

            $compressed = $this->decryptBytes(substr($blob, 4));
            $plainDump = gzdecode($compressed);
            if ($plainDump === false) {
                throw new RuntimeException('Gagal mendekompresi payload arsip backup.');
            }

            $targetDir = dirname($targetPath);
            if (! is_dir($targetDir) && ! mkdir($targetDir, 0750, true) && ! is_dir($targetDir)) {
                throw new RuntimeException("Gagal membuat direktori tujuan restore: {$targetDir}");
            }

            if (file_put_contents($targetPath, $plainDump, LOCK_EX) === false) {
                throw new RuntimeException("Gagal menulis hasil pemulihan ke: {$targetPath}");
            }

            $counts = self::countSqliteDomainTables($targetPath);
            $totalRows = array_sum($counts);

            $this->info("Pemulihan terverifikasi ke: {$this->relativeDisplayPath($targetPath)} (total {$totalRows} baris pada " . count($counts) . ' tabel domain).');

            return self::SUCCESS;
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }
    }

    /**
     * Menghitung jumlah baris seluruh tabel domain CAKAP pada berkas SQLite tertentu.
     *
     * @return array<string, int>
     */
    public static function countSqliteDomainTables(string $sqlitePath): array
    {
        $pdo = new PDO('sqlite:' . $sqlitePath);
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

        $counts = [];
        foreach (self::DOMAIN_TABLES as $table) {
            $stmt = $pdo->query("SELECT COUNT(*) FROM \"{$table}\"");
            $counts[$table] = (int) $stmt->fetchColumn();
        }

        return $counts;
    }

    private function dumpSqlite(string $connectionName): string
    {
        $sourceOption = $this->option('source');
        $dbPath = is_string($sourceOption) && $sourceOption !== ''
            ? $sourceOption
            : (string) config("database.connections.{$connectionName}.database", '');

        if ($dbPath === '' || $dbPath === ':memory:') {
            throw new RuntimeException('Backup SQLite memerlukan berkas database fisik (bukan :memory:). Gunakan --source=<path> jika menguji dari mode memori.');
        }

        if (! is_file($dbPath)) {
            throw new RuntimeException("Berkas SQLite tidak ditemukan: {$dbPath}");
        }

        // Pastikan WAL ter-flush jika koneksi aktif menunjuk berkas yang sama.
        if ($sourceOption === null || $sourceOption === '') {
            try {
                DB::connection($connectionName)->statement('PRAGMA wal_checkpoint(TRUNCATE)');
            } catch (\Throwable) {
                // Lanjutkan pembacaan langsung bila database tidak memakai mode WAL.
            }
        }

        $bytes = file_get_contents($dbPath);
        if ($bytes === false || $bytes === '') {
            throw new RuntimeException("Gagal membaca berkas SQLite: {$dbPath}");
        }

        return $bytes;
    }

    private function dumpMysql(string $connectionName): string
    {
        $cfg = (array) config("database.connections.{$connectionName}", []);
        $host = (string) ($cfg['host'] ?? '127.0.0.1');
        $port = (string) ($cfg['port'] ?? '3306');
        $database = (string) ($cfg['database'] ?? '');
        $username = (string) ($cfg['username'] ?? '');
        $password = (string) ($cfg['password'] ?? '');

        if ($database === '' || $username === '') {
            throw new RuntimeException('Konfigurasi koneksi MySQL belum lengkap untuk backup.');
        }

        $cmd = [
            'mysqldump',
            '--single-transaction',
            '--quick',
            "--host={$host}",
            "--port={$port}",
            "--user={$username}",
            $database,
        ];

        $env = array_merge($_ENV, ['MYSQL_PWD' => $password]);
        $descriptors = [
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w'],
        ];

        $process = proc_open($cmd, $descriptors, $pipes, null, $env);
        if (! is_resource($process)) {
            throw new RuntimeException('Gagal menjalankan proses mysqldump.');
        }

        $stdout = stream_get_contents($pipes[1]) ?: '';
        $stderr = stream_get_contents($pipes[2]) ?: '';
        fclose($pipes[1]);
        fclose($pipes[2]);
        $exitCode = proc_close($process);

        if ($exitCode !== 0 || $stdout === '') {
            throw new RuntimeException('mysqldump gagal: ' . trim($stderr));
        }

        return $stdout;
    }

    private function encryptBytes(string $plaintext): string
    {
        $key = $this->resolveKey();
        $iv = random_bytes(12);
        $tag = '';

        $ciphertext = openssl_encrypt($plaintext, self::CIPHER, $key, OPENSSL_RAW_DATA, $iv, $tag);
        if ($ciphertext === false) {
            throw new RuntimeException('Gagal mengenkripsi arsip backup.');
        }

        return $iv . $tag . $ciphertext;
    }

    private function decryptBytes(string $blob): string
    {
        if (strlen($blob) <= 28) {
            throw new RuntimeException('Payload terenkripsi tidak lengkap.');
        }

        $key = $this->resolveKey();
        $iv = substr($blob, 0, 12);
        $tag = substr($blob, 12, 16);
        $ciphertext = substr($blob, 28);

        $plain = openssl_decrypt($ciphertext, self::CIPHER, $key, OPENSSL_RAW_DATA, $iv, $tag);
        if ($plain === false) {
            throw new RuntimeException('Dekripsi arsip backup gagal: kunci salah atau arsip rusak.');
        }

        return $plain;
    }

    private function resolveKey(): string
    {
        $raw = (string) (config('cakap.backup.encryption_key') ?: config('app.key', ''));
        if ($raw === '') {
            throw new RuntimeException('BACKUP_ENCRYPTION_KEY atau APP_KEY belum dikonfigurasi.');
        }

        return hash('sha256', $raw, true);
    }

    private function relativeDisplayPath(string $absolutePath): string
    {
        $base = rtrim(str_replace('\\', '/', base_path()), '/') . '/';
        $normalized = str_replace('\\', '/', $absolutePath);

        if (str_starts_with($normalized, $base)) {
            return substr($normalized, strlen($base));
        }

        return $normalized;
    }
}
