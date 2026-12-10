# PDF Insight — dziennik pracy z AI

Codex wspierał analizę briefu, planowanie etapów, implementację i weryfikację aplikacji.
Propozycje sprawdzaliśmy względem wymagań projektu, a wyniki analizy PDF porównywaliśmy
z danymi w dokumentach testowych.

## Narzędzia

| Narzędzie                                | Zastosowanie                                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| ChatGPT (Codex)                          | Analiza briefu, planowanie prac, przygotowanie kodu, diagnozowanie błędów i dokumentacja.         |
| Vite, TypeScript, ESLint, Prettier i Git | Przygotowanie szkieletu projektu, kontrola typów i stylu oraz wersjonowanie zmian.                |
| Vitest i Chrome                          | Testy schematu JSON, zachowania API oraz przepływu od wgrania PDF do pobrania wyniku.             |
| Groq i Cloudflare Workers AI             | Testy jakości i czasu analizy. Końcowa integracja korzysta z GPT-OSS 20B w Cloudflare Workers AI. |

## Kluczowe prompty

Prompty opracowano na podstawie przebiegu prac nad projektem.

1. **Zakres i kryteria odbioru**

   Przeanalizuj brief PDF Insight, ustal kolejność prac według priorytetów i zaplanuj weryfikację każdego wymagania obowiązkowego. Uwzględnij zarówno wyświetlenie wyniku w mniej niż 30 sekund, jak i pobranie zwalidowanego pliku JSON.

2. **Odczyt PDF i interfejs**

   Zaimplementuj w React i TypeScript wybór pliku oraz przeciąganie PDF. Odczytuj tekst w przeglądarce przy użyciu PDF.js. Sprawdź limit 10 MB, obsłuż pliki bez warstwy tekstowej i przygotuj czytelne stany interfejsu po polsku.

3. **Analiza AI i walidacja danych**

   Zaprojektuj API, które traktuje treść dokumentu jako dane i generuje 3–5 zdań w języku źródła. Waliduj wynik zgodnie ze schematem z briefu, stosuj `null` lub puste tablice dla brakujących danych i ponów próbę raz, jeśli odpowiedź nie przejdzie walidacji.

4. **Długie dokumenty i limity usług**

   Zdiagnozuj odrzucenie długiego PDF przez Groq Free. Zaprojektuj podział tekstu i scalanie wyników, a następnie sprawdź, czy Cloudflare Workers AI Free może przetworzyć ten sam raport w jednym zapytaniu.

5. **Weryfikacja przed oddaniem**

   Sprawdź w Chrome pełny przepływ na fikcyjnym raporcie. Porównaj kwoty i daty ze źródłem, zmierz czas od uruchomienia analizy do wyświetlenia wyniku i zweryfikuj pobrany JSON. Udokumentuj wyniki testów oraz kroki pozostałe przed publikacją demo.

## Błędy i poprawki

| Co wykryliśmy                                                                                                          | Jak to zweryfikowaliśmy                                                        | Co poprawiliśmy                                                                                                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Pierwszy szablon React z Vite zawierał Oxlint, podczas gdy brief wymagał ESLint i Prettiera.                           | Porównaliśmy wygenerowany `package.json` z wymaganiami projektu.               | Skonfigurowaliśmy ESLint i Prettiera oraz dobraliśmy wersję TypeScript zgodną z `typescript-eslint`.                                                                                                   |
| Wygenerowana konfiguracja PDF.js zawierała opcję `isEvalSupported`, której używana wersja biblioteki nie obsługuje.    | Kompilator TypeScript wskazał właściwość spoza typu konfiguracji PDF.js.       | Usunęliśmy opcję i ponownie zweryfikowaliśmy kompilację oraz odczyt PDF w przeglądarce.                                                                                                                |
| W pierwszej integracji z Groq model zwracał podsumowanie jako jeden tekst, który czasami nie spełniał wymogu 3–5 zdań. | Sprawdziliśmy odpowiedzi modelu i błędy walidacji na fikcyjnej fakturze.       | Model zwraca tablicę 3–5 zdań. API łączy je w pole tekstowe wymagane w eksporcie i waliduje końcowy JSON.                                                                                              |
| Groq Free odrzucił analizę dłuższego dokumentu w jednym zapytaniu.                                                     | Na fikcyjnym raporcie sprawdziliśmy odpowiedzi API i działanie limitu tokenów. | Dodaliśmy podział tekstu i scalanie wyników. Po przejściu na Cloudflare Workers AI pełny raport testowy zmieścił się w jednym zapytaniu, a podział pozostał dostępny po odrzuceniu zbyt dużego tekstu. |

## Wyniki weryfikacji

- Na Node.js 24 przeszło 18 testów Vitest, sprawdzenie typów, build, lint oraz kontrola formatowania. Testy obejmują walidację schematu, ponowienie błędnej odpowiedzi, limity i scalenie wyników z fragmentów.
- W Chrome sprawdziliśmy odczyt fikcyjnego 12-stronicowego raportu, analizę przez wdrożony backend Cloudflare i pobranie JSON. Wynik pojawił się po około 5 sekundach. CORS backendu dopuszczał lokalny frontend.
- Po przeglądzie kodu zestaw rozszerzyliśmy do 23 testów. Sprawdziliśmy m.in. przerwanie odczytu zawieszonej odpowiedzi modelu, limit jej rozmiaru oraz walidację strumienia w przeglądarce. Test buildu dla GitHub Pages wykrył błędną ścieżkę zasobów PDF.js. Poprawiliśmy ją i dodaliśmy kontrolę tych zasobów do CI.
