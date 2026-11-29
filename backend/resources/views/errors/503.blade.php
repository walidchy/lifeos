@php($french = request()->getPreferredLanguage(['en', 'fr']) === 'fr')
<!doctype html>
<html lang="{{ $french ? 'fr' : 'en' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>{{ $french ? 'Service indisponible | LifeOS' : 'Service unavailable | LifeOS' }}</title>
    <style>
        :root { color-scheme: light dark; font-family: system-ui, sans-serif; background: #f7f8f3; color: #17251e; }
        body { margin: 0; padding: 21px; box-sizing: border-box; min-height: 100vh; display: grid; place-items: center; }
        main { width: min(100%, 470px); }
        .brand { display: flex; align-items: center; gap: 10px; font-weight: 750; font-size: 20px; }
        h1 { font-size: clamp(1.9rem, 6vw, 3.25rem); line-height: 1; letter-spacing: -.055em; margin: 24px 0 10px; }
        p { color: #526058; line-height: 1.55; }
        a { display: inline-block; color: #fff; background: #175c46; font-weight: 650; padding: 11px 15px; border-radius: 8px; margin-top: 6px; text-decoration: none; }
        a:hover { text-decoration: underline; }
        a:focus-visible { outline: 2px solid #24815c; outline-offset: 3px; }
        @media (prefers-color-scheme: dark) { :root { background: #141a17; color: #e9efe9; } p { color: #aab8ad; } a:focus-visible { outline-color: #9be1b5; } }
    </style>
</head>
<body>
<main>
    <div class="brand"><svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="5" fill="#175c46"/><path d="M5 15.5 10.5 10l4 4L19 9.5M5 19.5l5.5-5.5 4 4 4.5-4.5" fill="none" stroke="#f3f8ee" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="5" r="1.3" fill="#f3f8ee"/></svg> LifeOS</div>
    <h1>{{ $french ? 'LifeOS est temporairement indisponible' : 'LifeOS is temporarily unavailable' }}</h1>
    <p>{{ $french ? 'L’espace de travail est momentanément inaccessible. Réessayez dans quelques instants.' : 'Your workspace is temporarily offline. Try again in a moment.' }}</p>
    <a href="">{{ $french ? 'Réessayer' : 'Try again' }}</a>
</main>
</body>
</html>
