# PDF Insight

Aplikacja webowa do podsumowywania dokumentów PDF i eksportu danych do JSON.

Pierwsza iteracja zawiera szkielet React + TypeScript z Vite i przygotowanie wdrożenia na GitHub Pages.

## Uruchomienie lokalne

Wymagany jest Node.js 24.

```sh
npm ci
npm run dev
```

`npm run lint` sprawdza kod, `npm run format:check` sprawdza formatowanie, a `npm run build` sprawdza typy i tworzy kompilację produkcyjną. Zmienna `VITE_API_URL` jest przeznaczona na publiczny adres API po jego wdrożeniu.

## GitHub Pages

W ustawieniach repozytorium wybierz **Settings → Pages → Build and deployment → Source → GitHub Actions**. Workflow można uruchomić z zakładki **Actions** lub przez wysłanie zmian na `main`. Ścieżkę bazową aplikacji workflow odczytuje z konfiguracji GitHub Pages.
