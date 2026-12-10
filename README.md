# PDF Insight

Aplikacja React do podsumowywania dokumentów PDF i eksportu danych do JSON. PDF.js odczytuje
tekst w przeglądarce, a Tesseract.js rozpoznaje tekst na zeskanowanych stronach. Po wybraniu
analizy frontend wysyła odczytany tekst do API, które
kontaktuje się z Cloudflare Workers AI. Zod sprawdza wynik po stronie API i ponownie przed wyświetleniem.

## Uruchomienie lokalnego frontendu

Wymagany jest Node.js 24 zgodnie z `.nvmrc`. W pliku `.env.local` ustaw adres wdrożonego
API. Ten Worker przyjmuje zapytania z frontendu pod adresem `http://localhost:5173`.

```dotenv
VITE_API_URL=https://pdf-insight-api.pdf-insight-kateotto.workers.dev
```

```sh
nvm install
npm ci
npm run dev
```

Otwórz [http://localhost:5173](http://localhost:5173). Przeciągnij PDF lub wybierz go z dysku,
kliknij **Analizuj dokument**, a po otrzymaniu wyniku kliknij **Pobierz JSON**.

## Praca nad backendem

Aby uruchomić też backend lokalnie, ustaw `VITE_API_URL=http://localhost:8787` w `.env.local`
i uruchom Vite ponownie. Wrangler łączy lokalny backend z modelem
`@cf/openai/gpt-oss-20b` przez binding `AI`. Wymagane są konto na planie Workers Free
i aktywna [subdomena workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/).

```sh
npx wrangler login
npm run dev:api
```

`ALLOWED_ORIGIN` w `wrangler.jsonc` wskazuje źródło frontendu dozwolone przez CORS.
`.env.example` zawiera adres lokalnego backendu.

## Publikacja demo na GitHub Pages

1. Wdróż osobne API demonstracyjne poleceniem `npx wrangler deploy --env demo`. Konfiguracja
   tego środowiska dopuszcza przez CORS `https://kateotto.github.io`.
2. W ustawieniach repozytorium wybierz GitHub Actions jako źródło GitHub Pages. Dodaj
   zmienną repozytorium `VITE_API_URL` z adresem HTTPS Workera demonstracyjnego.
3. Uruchom workflow GitHub Pages dla gałęzi `main`. Workflow sprawdzi kod i testy przed
   publikacją. Po wdrożeniu wgraj PDF na stronie i sprawdź pobrany JSON.

## Weryfikacja

```sh
npm run test
npm run lint
npm run format:check
npm run build
```

Testy sprawdzają schemat wyniku i zachowanie API z podstawionymi odpowiedziami Workers AI.
Build sprawdza typy frontendu i API oraz tworzy statyczny frontend w `dist/`.

## Decyzje i ograniczenia

- Maksymalny rozmiar PDF to 10 MB, a limit odczytanego tekstu wynosi 120 000 znaków.
  Na stronach bez czytelnej warstwy tekstowej uruchamia się OCR w językach polskim i angielskim.
  Obrazy skanów są przetwarzane w przeglądarce. Czas i dokładność OCR zależą od jakości skanu
  i wydajności urządzenia.
- API wysyła cały tekst w jednym zapytaniu. Jeśli Workers AI odrzuci jego rozmiar, API
  dzieli tekst na części i scala wyniki w jeden JSON. Dzielona analiza może potrwać kilka
  minut. Łączny limit analizy wynosi 10 minut, a jedno żądanie może uruchomić do 48
  zapytań do modelu, łącznie z ponowieniami i scalaniem.
- Plan Workers Free ma dzienną pulę 10 000 Neurons. Po jej wyczerpaniu dostęp do modelu
  wraca o 00:00 UTC. [Cennik Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/).
- Do Cloudflare trafia odczytany tekst. Nazwę pliku i liczbę stron API dołącza do
  zwalidowanego wyniku. Historia przechowuje pięć ostatnich wyników JSON w IndexedDB na
  tym urządzeniu. Wyniki można ponownie otworzyć lub usunąć za pomocą przycisku
  **Wyczyść historię**. Plik PDF i jego pełna treść zostają poza historią.
- API dopuszcza cztery żądania na minutę z jednego adresu IP i raz ponawia odpowiedź, która
  nie przechodzi walidacji. Zapytanie do modelu ma limit 24 sekund na odpowiedź.
- Trafność podsumowania zależy od jakości warstwy tekstowej PDF i odpowiedzi modelu.
