# Security Audit & Hardening — HPL // Visual Research

Актуальный отчёт по аудиту и hardening-слою портфолио (`Next.js 16` + `Supabase` + `K3s/Traefik`).

## 1. Обнаруженные уязвимости и принятые меры

| № | Проблема | Риск | Принятая мера |
|---|----------|------|---------------|
| 1 | Уязвимые версии Next.js (`16.2.10`) с критическими advisories | Critical | Зависимости обновлены до `next` и `eslint-config-next` `^16.5.3` (`package.json`). |
| 2 | Утечка `NEXT_PUBLIC_ADMIN_EMAIL` в клиентский бандл, `.env.production` и `.env.example` | High | Переменная полностью удалена из `.env.production`, `.env.example` и клиентского кода. Добавлена опциональная серверная переменная `ADMIN_ALLOWED_EMAIL` (сравнение SHA-256 дайджестов через `crypto.timingSafeEqual`). |
| 3 | Проверка авторизации через локальный `getSession()` вместо серверной проверки `getUser()` | High | `sbGetAuthenticatedUser()` и `sbIsAuthenticated()` в `src/lib/supabase.ts` проверяют JWT напрямую через `auth.getUser()`. Серверные эндпоинты проверяют Bearer JWT через `verifySupabaseBearerToken()`. |
| 4 | Отсутствие brute-force rate limit и CSRF-проверки на входе в админку | High | Добавлены серверные маршруты `POST /api/admin/login` и `POST /api/admin/logout` с `verifySameOrigin()` (проверка `sec-fetch-site`, `Origin`/`Referer`) и sliding-window rate limiter (`5` неудачных попыток за `15` минут по SHA-256 хэшу IP и email). При неразрешённом email возвращается единый `401` без enumeration. |
| 5 | Отсутствие HTTP security headers (CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, COOP, CORP, X-Robots-Tag) и заголовок `X-Powered-By` | High | В `next.config.ts` заданы `poweredByHeader: false` и строгие заголовки на `/:path*`, а также `X-Robots-Tag: noindex, nofollow...` и `Cache-Control: no-store` на `/admin` и `/api/:path*`. В production CSP отсутствует `'unsafe-eval'`. |
| 6 | Отсутствие `robots.txt` (индексация `/admin` и `/api`) | Low | Добавлен `src/app/robots.ts` (`MetadataRoute.Robots`), разрешающий `/` и запрещающий `/admin`, `/admin/`, `/api`, `/api/`. |
| 7 | Загрузка SVG/HTML-файлов (stored XSS на домене storage) | High | В `src/lib/security.ts` добавлена функция `validateUploadFile()` (строгий MIME allowlist: JPG, PNG, WebP, AVIF, GIF, MP4, WebM; лимиты 15 MB для изображений и 50 MB для видео; расширение определяется только из проверенного MIME). В `supabase/security-rls.sql` добавлено ограничение на бакет `images`. |
| 8 | Использование `dangerouslySetInnerHTML` в админ-панели | High | Удалено из `src/`; автоматическая проверка в `scripts/security-check.mjs` блокирует `dangerouslySetInnerHTML`, `eval(` и `new Function(`. |
| 9 | Несанитизированные ссылки контактов, внешних URL и медиа | Medium | `sanitizeExternalUrl()` и `sanitizeMediaUrl()` в `src/lib/security.ts` отсекают `javascript:`, `vbscript:`, `data:`, управляющие символы и protocol-relative ссылки `//`. `src/lib/supabase.ts` применяет их на чтении и записи. |
| 10 | Хранение токенов сессии в `localStorage` | Medium | Клиент Supabase переключён на `sessionStorage` (сессия сбрасывается при закрытии вкладки), а `POST /api/admin/login` дополнительно выставляет подписанную HMAC-SHA256 cookie `hpl_admin_session` (`HttpOnly; SameSite=Strict`, `Secure` в production по HTTPS). |
| 11 | Отсутствие `securityContext` и `automountServiceAccountToken: false` в Kubernetes | Medium | В `k8s/helm/hppl/templates/deployment.yaml` добавлены `automountServiceAccountToken: false`, `runAsNonRoot: true`, `runAsUser: 1001`, `runAsGroup: 1001`, `allowPrivilegeEscalation: false` и `capabilities.drop: ["ALL"]` (без `readOnlyRootFilesystem: true`, чтобы не нарушить runtime-запись Next.js). |
| 12 | Ошибка RLS при `.upsert()` на таблице `laboratory` | Medium | `sbSaveLaboratory()` сначала выполняет `UPDATE` строки `id = 1` и при её отсутствии делает fallback на `INSERT`, избегая падения, если разрешён только `UPDATE`. |
| 13 | Истёкший `GH_PAT` при релизе `v0.6.0` | Operational | Вне кода приложения: необходимо обновить секрет `GH_PAT` в настройках репозитория GitHub Actions перед следующим релизом. |

## 2. Примечание по `upgrade-insecure-requests`

Директива CSP `upgrade-insecure-requests` намеренно не добавлена в `next.config.ts`, чтобы локальный прогон `npm run start` по `http://127.0.0.1:3000` (и headless-проверки) не ломал загрузку подресурсов. В production HTTP -> HTTPS редирект выполняется кластерным Traefik, а браузерный апгрейд обеспечивается заголовком `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`.

## 3. Автоматическая проверка и CI

Локально:

```bash
npm run security:check
```

Скрипт `scripts/security-check.mjs` (без внешних зависимостей) проверяет:
1. Отсутствие `dangerouslySetInnerHTML`, `eval(`, `new Function(` в `src/`.
2. Отсутствие `NEXT_PUBLIC_ADMIN_EMAIL` (в коде), `service_role` и старого email-идентификатора в `src/` и `.env.production`.
3. Наличие `poweredByHeader: false`, CSP, HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` в `next.config.ts`.
4. Запрет `/admin` в `src/app/robots.ts`.
5. Проверку сессии через `getUser()` и вызов `validateUploadFile()` в `src/lib/supabase.ts`.
6. Защиту `/api/admin/login` (`verifySameOrigin`, `checkLoginRateLimit`) и `/api/admin/security-check` (`verifySupabaseBearerToken`).
7. `runAsNonRoot: true` и `allowPrivilegeEscalation: false` в `k8s/helm/hppl/templates/deployment.yaml`.

В CI (`.github/workflows/ci.yml`) используется Node `22`, и шаг `npm run security:check` выполняется между `npm run lint` и `npm run build`.

## 4. Серверные эндпоинты безопасности

- `POST /api/admin/login` — same-origin проверка, валидация JSON, rate limit (`429` + `Retry-After`), серверная проверка `ADMIN_ALLOWED_EMAIL`, `signInWithPassword` + повторная верификация `getUser()`, установка `HttpOnly; SameSite=Strict` cookie `hpl_admin_session`.
- `POST /api/admin/logout` — same-origin проверка, best-effort отзыв Bearer-токена и принудительное удаление `hpl_admin_session` (`Max-Age=0`).
- `GET /api/admin/security-check` — закрыт строгой проверкой `Authorization: Bearer <jwt>` (`401`/`403` без валидного токена); возвращает `SecurityCheckReport` с проверкой заголовков, защиты входа, состояния `ADMIN_ALLOWED_EMAIL` и live-проверкой чтения таблиц `projects`, `laboratory` (`id = 1`), `contacts`.

## 5. Опциональные серверные переменные окружения

Никогда не добавляйте префикс `NEXT_PUBLIC_` к этим переменным:

- `ADMIN_ALLOWED_EMAIL` — один email или список через запятую. Если задан, только указанные адреса допускаются к `/api/admin/login` и `/api/admin/security-check`.
- `ADMIN_COOKIE_SECRET` — секрет (32+ байта в hex) для подписи `hpl_admin_session` HMAC-SHA256. Если не задан, генерируется случайный криптографический секрет при старте процесса.

## 6. Чеклист блокировки в Supabase Dashboard (4 шага)

1. **Применить RLS и Storage-политики:** открыть `supabase/security-rls.sql`, заменить `REPLACE_WITH_ADMIN_EMAIL` на рабочий admin email, выполнить в *SQL Editor* и убедиться по диагностическим `SELECT`, что `rowsecurity = true` и не осталось старых permissive-политик.
2. **Отключить публичную регистрацию:** *Authentication → Sign In / Providers* → выключить *Allow new users to sign up*. В *Authentication → Users* должен остаться только один доверенный admin-аккаунт.
3. **Включить MFA (TOTP) и ротировать пароль:** активировать TOTP-фактор для admin-аккаунта и использовать уникальный стойкий пароль.
4. **Проверить бакет `images` и секреты деплоя:** убедиться в *Storage → Buckets → images*, что лимит составляет `50 MB` и в списке разрешённых MIME нет `image/svg+xml` и `text/html`. По желанию задать серверные секреты `ADMIN_ALLOWED_EMAIL` и `ADMIN_COOKIE_SECRET` в окружении контейнера, а также обновить истёкший `GH_PAT` в GitHub Actions.
