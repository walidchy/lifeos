@php($french = request()->getPreferredLanguage(['en', 'fr']) === 'fr')
<!doctype html>
<html lang="{{ $french ? 'fr' : 'en' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <meta name="theme-color" content="#0b1430">
    <title>{{ $french ? 'Service indisponible | LifeOS' : 'Service unavailable | LifeOS' }}</title>
    <style>
      :root { color-scheme: dark; font: 1.05rem/1.55 system-ui, sans-serif; }
      body { box-sizing: border-box; position: relative; min-height: 100vh; min-height: 100dvh; margin: 0; padding: 24px clamp(18px, 4.5vw, 64px); overflow: hidden; background: linear-gradient(#0b1430 30%, #1a2754 62%, #37447a 80%); color: #fff; }
      .view { position: absolute; inset: auto 0 0; width: 100%; height: max(260px, 26vw); }
      .moon { position: absolute; inset: 15vh 14vw auto auto; width: clamp(64px, 10vw, 120px); aspect-ratio: 1; border-radius: 50%; background: radial-gradient(circle at 34% 34%, #fffdf3 0 26%, #dfe4f4 70%); box-shadow: 0 0 0 12px #ffffff14, 0 0 70px 14px #cfd9ff3d; }
      main { position: relative; max-width: 33rem; padding-top: 15vh; }
      h1 { margin: 18px 0 0; font: 750 clamp(2.4rem, 7vw, 4.4rem)/.98 system-ui, sans-serif; letter-spacing: -.035em; }
      p { max-width: 24rem; color: #d3dcf3; }
      a { display: inline-block; margin-top: 8px; padding: .75rem 1.3rem; border-radius: 11px; background: #fff; color: #14213d; font-weight: 700; text-decoration: none; }
      a:focus-visible { outline: 3px solid #fff; outline-offset: 4px; }
    </style>
</head>
<body>
    <div class="moon"></div>
    <svg class="view" viewBox="0 0 1600 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <path fill="#2c3a66" d="M0 190 130 110 230 60 300 44 420 94 500 50 610 8 720 60 790 100 910 30 1010 84 1100 116 1250 40 1370 100 1480 76 1600 130V400H0Z" />
      <path fill="#7c8cba" d="m500 50 110-42 110 52-34 10-26-22-22 24-28-30-30 34-22-24-26 14Zm330 26 80-46 72 40-28 4-22-14-24 18-20-20-26 16Zm350-1 70-35 72 36-26 4-22-14-22 18-22-18-20 12Z" />
      <path fill="#1d294e" d="M0 240Q220 170 470 214T960 196t640 30v174H0Z" />
      <path fill="#1c2346" d="M0 400V300h40v-16h16v16h16v-16h16v16h16v-16h16v16h180v-30h18v-14h14v14h14v-14h14v14h18v30h380v-90h10v-16h40v16h10v90h330v-30h18v-14h14v14h14v-14h14v14h18v30h404v100Z" />
      <path fill="#ffd67e" d="M782 228h12v16h-12zM782 256h12v16h-12zM420 330h12v12h-12zM470 330h12v12h-12zM980 330h12v12h-12zM1040 330h12v12h-12zM1310 330h12v12h-12z" />
      <path fill="#0f1731" d="M0 366q400-20 800-6t800-4v44H0Z" />
    </svg>
    <main>
        <svg width="56" height="56" role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><title>LifeOS</title><clipPath id="a"><rect width="48" height="48" rx="13"/></clipPath><g clip-path="url(#a)"><path fill="#1b2f5b" d="M0 0h48v48H0z"/><circle cx="31" cy="18.5" r="8.5" fill="#f6a93b"/><path fill="#fff" d="M-2 42 15.5 18.5 23 28.5l6-7.5L50 44v8H-2Z"/><path fill="#c04e31" d="M-2 40.5Q12 34 25 38.5T50 36v14H-2Z"/></g></svg>
        <h1>{{ $french ? 'LifeOS est temporairement indisponible' : 'LifeOS is temporarily unavailable' }}</h1>
        <p>{{ $french ? 'L’espace de travail est momentanément inaccessible. Réessayez dans quelques instants.' : 'Your workspace is temporarily offline. Try again in a moment.' }}</p>
        <a href="">{{ $french ? 'Réessayer' : 'Try again' }}</a>
    </main>
</body>
</html>
