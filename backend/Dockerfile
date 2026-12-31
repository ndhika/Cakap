FROM php:8.3-cli-alpine

WORKDIR /var/www/html

RUN apk add --no-cache \
    ca-certificates \
    sqlite \
    sqlite-dev \
    oniguruma-dev \
    libzip-dev \
    icu-dev \
    && docker-php-ext-install pdo_mysql pdo_sqlite mbstring bcmath intl zip

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

COPY . .

RUN composer install --no-dev --optimize-autoloader --no-interaction --no-blocking \
    && mkdir -p database storage/framework/cache storage/framework/sessions storage/framework/views bootstrap/cache

EXPOSE 8000

CMD ["sh", "-c", "php artisan serve --host=0.0.0.0 --port=${PORT:-8000}"]
