# Praca z AI

## Narzędzia

- ChatGPT (Codex) do planowania iteracji, przygotowania zmian i weryfikacji kodu.
- Vite, ESLint, Prettier i Git do generowania szkieletu, sprawdzania projektu i zapisu zmian.

## Prompty

1. „Przeanalizuj plik i zaproponuj kroki, biorąc pod uwagę że będziemy to razem vibe codowac”
2. „zacznijmy od postawienia projketu i polaczenia go z githubem”

## Weryfikacja propozycji

Pierwsze podejście użyło aktualnego szablonu React z Vite. Przegląd wygenerowanego `package.json` pokazał, że szablon używał Oxlint, podczas gdy brief wymaga ESLint i Prettier. Zmieniliśmy konfigurację na ESLint oraz Prettier i dobraliśmy wersję TypeScript zgodną z zakresem obsługiwanym przez typescript-eslint.
