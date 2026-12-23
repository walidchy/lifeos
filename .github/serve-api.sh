#!/usr/bin/env bash
# Serves the API on 127.0.0.1:8000 with nginx and PHP-FPM, as the current user.
# The browser tests then meet the same kind of server as a real installation.
set -euo pipefail

public=$(cd "$(dirname "$0")/../backend/public" && pwd)
port=${PORT:-8000}
run=${RUN_DIR:-$(mktemp -d)} # holds the settings and the logs
mkdir -p "$run"

cat > "$run/fpm.conf" <<CONF
[global]
error_log = $run/php.log
[api]
listen = $run/php.sock
pm = static
pm.max_children = 4
clear_env = no
catch_workers_output = yes
CONF

cat > "$run/nginx.conf" <<CONF
daemon off;
pid $run/nginx.pid;
error_log $run/nginx.log warn;
events {}
http {
    include /etc/nginx/mime.types;
    access_log off;
    client_max_body_size 20m;
    client_body_temp_path $run/body;
    fastcgi_temp_path $run/fastcgi;
    proxy_temp_path $run/proxy;
    uwsgi_temp_path $run/uwsgi;
    scgi_temp_path $run/scgi;
    server {
        listen 127.0.0.1:$port;
        root $public;
        location / { try_files \$uri /index.php\$is_args\$args; }
        location = /index.php {
            include /etc/nginx/fastcgi_params;
            fastcgi_param SCRIPT_FILENAME $public/index.php;
            fastcgi_buffers 16 16k;
            fastcgi_buffer_size 32k;
            fastcgi_pass unix:$run/php.sock;
        }
    }
}
CONF

"${PHP_FPM:-php-fpm8.2}" --nodaemonize --fpm-config "$run/fpm.conf" &
fpm=$!
nginx -c "$run/nginx.conf" -p "$run" &
web=$!
trap 'kill "$fpm" "$web" 2>/dev/null || true; wait; cat "$run"/*.log' EXIT
wait -n
