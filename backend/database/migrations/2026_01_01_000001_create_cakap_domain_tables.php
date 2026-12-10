<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('posyandu', function (Blueprint $table) {
            $table->id('posyandu_id');
            $table->string('nama');
            $table->string('desa');
            $table->string('rw')->nullable();
            $table->unsignedBigInteger('bidan_pembina_id')->nullable();
        });

        Schema::create('pengguna', function (Blueprint $table) {
            $table->id('pengguna_id');
            $table->string('username')->unique();
            $table->string('password_hash');
            $table->string('nama');
            $table->string('peran', 20);
            $table->foreignId('posyandu_id')
                ->nullable()
                ->constrained('posyandu', 'posyandu_id')
                ->nullOnDelete();
            $table->boolean('aktif')->default(true);
        });

        Schema::table('posyandu', function (Blueprint $table) {
            $table->foreign('bidan_pembina_id')
                ->references('pengguna_id')
                ->on('pengguna')
                ->nullOnDelete();
        });

        Schema::create('wali', function (Blueprint $table) {
            $table->char('wali_id', 36)->primary();
            $table->string('nama');
            $table->string('telepon', 30)->nullable()->unique();
            $table->binary('nik_terenkripsi')->nullable();
            $table->string('hubungan', 50)->nullable();
            $table->string('otp_hash')->nullable();
            $table->string('otp_kadaluarsa', 40)->nullable();
            $table->unsignedTinyInteger('otp_percobaan')->default(0);
            $table->string('otp_diminta_pada', 40)->nullable();
        });

        Schema::create('balita', function (Blueprint $table) {
            $table->char('balita_id', 36)->primary();
            $table->string('nama');
            $table->date('tanggal_lahir');
            $table->char('jenis_kelamin', 1);
            $table->foreignId('posyandu_id')
                ->constrained('posyandu', 'posyandu_id');
            $table->char('wali_id', 36);
            $table->foreign('wali_id')->references('wali_id')->on('wali');
            $table->boolean('punya_kms')->default(true);
            $table->string('dibuat_pada', 40);
            $table->index(['posyandu_id', 'nama'], 'idx_balita_posyandu');
        });

        Schema::create('persetujuan_wali', function (Blueprint $table) {
            $table->char('persetujuan_id', 36)->primary();
            $table->char('balita_id', 36);
            $table->char('wali_id', 36);
            $table->string('versi_teks', 40);
            $table->string('disetujui_pada', 40);
            $table->foreignId('dicatat_oleh')->constrained('pengguna', 'pengguna_id');
            $table->foreign('balita_id')->references('balita_id')->on('balita');
            $table->foreign('wali_id')->references('wali_id')->on('wali');
        });

        Schema::create('penimbangan', function (Blueprint $table) {
            $table->char('penimbangan_id', 36)->primary();
            $table->char('balita_id', 36);
            $table->date('tanggal_timbang');
            $table->decimal('berat_kg', 5, 2);
            $table->decimal('tinggi_cm', 5, 2);
            $table->string('posisi_ukur', 20);
            $table->unsignedSmallInteger('umur_bulan');
            $table->foreignId('dicatat_oleh')->constrained('pengguna', 'pengguna_id');
            $table->string('dibuat_pada', 40);
            $table->string('diterima_server_pada', 40)->nullable();
            $table->foreign('balita_id')->references('balita_id')->on('balita');
            $table->index(['balita_id', 'tanggal_timbang'], 'idx_timbang_balita_tgl');
        });

        Schema::create('status_gizi', function (Blueprint $table) {
            $table->char('penimbangan_id', 36)->primary();
            $table->decimal('z_bbu', 5, 2)->nullable();
            $table->decimal('z_tbu', 5, 2)->nullable();
            $table->decimal('z_bbtb', 5, 2)->nullable();
            $table->string('kategori_bbu', 60)->nullable();
            $table->string('kategori_tbu', 60)->nullable();
            $table->string('kategori_bbtb', 60)->nullable();
            $table->string('naik_tidak', 10);
            $table->boolean('dua_t');
            $table->boolean('bgm');
            $table->boolean('perlu_rujukan');
            $table->string('alasan_rujukan')->nullable();
            $table->string('versi_standar', 40);
            $table->foreign('penimbangan_id')->references('penimbangan_id')->on('penimbangan');
        });

        Schema::create('rujukan', function (Blueprint $table) {
            $table->char('rujukan_id', 36)->primary();
            $table->string('kode_tiket', 30)->unique();
            $table->char('balita_id', 36);
            $table->char('penimbangan_id', 36)->unique();
            $table->string('alasan');
            $table->string('status', 30);
            $table->string('status_kirim', 20)->nullable();
            $table->string('dikirim_pada', 40)->nullable();
            $table->foreignId('diterbitkan_oleh')->constrained('pengguna', 'pengguna_id');
            $table->string('diterbitkan_pada', 40);
            $table->string('diterima_server_pada', 40)->nullable();
            $table->string('diterima_pada', 40)->nullable();
            $table->string('selesai_pada', 40)->nullable();
            $table->foreign('balita_id')->references('balita_id')->on('balita');
            $table->foreign('penimbangan_id')->references('penimbangan_id')->on('penimbangan');
            $table->index(['status', 'diterbitkan_pada'], 'idx_rujukan_status');
        });

        Schema::create('tindak_lanjut', function (Blueprint $table) {
            $table->char('tindak_lanjut_id', 36)->primary();
            $table->char('rujukan_id', 36);
            $table->foreignId('dicatat_oleh')->constrained('pengguna', 'pengguna_id');
            $table->text('catatan');
            $table->string('status_baru', 30);
            $table->string('dicatat_pada', 40);
            $table->foreign('rujukan_id')->references('rujukan_id')->on('rujukan');
        });

        Schema::create('standar_antropometri', function (Blueprint $table) {
            $table->id('standar_id');
            $table->string('indeks', 16);
            $table->char('jenis_kelamin', 1);
            $table->decimal('nilai_acuan', 5, 1);
            $table->decimal('sd_min3', 6, 3)->nullable();
            $table->decimal('sd_min2', 6, 3)->nullable();
            $table->decimal('sd_min1', 6, 3)->nullable();
            $table->decimal('median', 6, 3)->nullable();
            $table->decimal('sd_plus1', 6, 3)->nullable();
            $table->decimal('sd_plus2', 6, 3)->nullable();
            $table->decimal('sd_plus3', 6, 3)->nullable();
            $table->integer('kbm_gram')->nullable();
            $table->string('versi', 40);
            $table->index(['indeks', 'jenis_kelamin', 'nilai_acuan'], 'idx_standar_lookup');
        });

        Schema::create('jejak_audit', function (Blueprint $table) {
            $table->char('audit_id', 36)->primary();
            $table->foreignId('pengguna_id')->constrained('pengguna', 'pengguna_id');
            $table->string('jenis_aksi', 60);
            $table->string('jenis_objek', 60);
            $table->string('objek_id', 60);
            $table->text('detail')->nullable();
            $table->string('waktu', 40);
            $table->index(['waktu', 'jenis_aksi'], 'idx_audit_waktu');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('jejak_audit');
        Schema::dropIfExists('standar_antropometri');
        Schema::dropIfExists('tindak_lanjut');
        Schema::dropIfExists('rujukan');
        Schema::dropIfExists('status_gizi');
        Schema::dropIfExists('penimbangan');
        Schema::dropIfExists('persetujuan_wali');
        Schema::dropIfExists('balita');
        Schema::dropIfExists('wali');

        Schema::table('posyandu', function (Blueprint $table) {
            $table->dropForeign(['bidan_pembina_id']);
        });

        Schema::dropIfExists('pengguna');
        Schema::dropIfExists('posyandu');
    }
};
