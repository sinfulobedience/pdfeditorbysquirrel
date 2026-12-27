# Squirrel.pdf

[English](#english) · [Русский](#русский)

---

## English

A private PDF editor that runs entirely in the browser. No backend, no accounts, your files are never uploaded.

### Features
- Edit existing text using the fonts stored inside the PDF, with no rasterising or white patches
- Move, delete and add text, images and shapes; draw and highlight
- Merge, reorder and rotate pages; export to PDF or images

### Run locally
Download the repository, unpack **all** of it and open `index.html`. No installation or server is needed.

### Publish on GitHub Pages
1. Upload the **contents** of the project folder (not the ZIP file) to the repository root. Drag files and folders into **Add file → Upload files** so that `vendor/` keeps its structure.
2. Open **Settings → Pages → Deploy from a branch**, choose `main` and `/ (root)`.

### Fonts and limitations
- PDFs often contain only the characters they use. If a letter is missing, the editor uses the installed font (Chrome/Edge, with your permission), a `.ttf` you upload, or a bundled look-alike with a warning.
- Lines are not re-wrapped: much longer text is squeezed or runs past the margin.
- Text inside scanned pages cannot be edited seamlessly.

### Privacy
PDF processing happens on your device. Interface and web fonts are loaded from Google Fonts when online.

### Development
`pdf_engine.py` and `native_text.py` run in the browser through Pyodide. After editing them, run `python tools/build.py`.

### Licenses
- PyMuPDF / MuPDF: **AGPL-3.0** or a commercial licence from Artifex ([source](https://github.com/pymupdf/PyMuPDF))
- Pyodide: MPL-2.0 ([source](https://github.com/pyodide/pyodide))
- Other libraries: see `vendor/lib/`; fonts: see `vendor/fonts/`

---

## Русский

Приватный PDF-редактор, который полностью работает в браузере. Без бэкенда и регистрации, файлы никуда не загружаются.

### Возможности
- Правка существующего текста шрифтами из самого PDF, без картинок и белых заплаток
- Перемещение, удаление и добавление текста, изображений и фигур; рисование и выделение
- Объединение, перестановка и поворот страниц; экспорт в PDF или изображения

### Локальный запуск
Скачайте репозиторий, распакуйте его **целиком** и откройте `index.html`. Установка и сервер не нужны.

### Публикация на GitHub Pages
1. Загрузите в корень репозитория **содержимое** папки проекта (не ZIP-архив). Перетащите файлы и папки в **Add file → Upload files**, чтобы сохранилась структура `vendor/`.
2. Откройте **Settings → Pages → Deploy from a branch**, выберите `main` и `/ (root)`.

### Шрифты и ограничения
- В PDF часто сохранены только использованные символы. Если буквы не хватает, редактор берёт установленный шрифт (Chrome/Edge, с вашего разрешения), загруженный вами `.ttf` или похожий из комплекта с предупреждением.
- Абзацы не переносятся заново: сильно удлинённая строка сожмётся или выйдет за поле.
- Текст на сканах отредактировать бесшовно нельзя.

### Приватность
PDF обрабатывается на вашем устройстве. Шрифты интерфейса и веб-шрифты при наличии интернета загружаются из Google Fonts.

### Разработка
`pdf_engine.py` и `native_text.py` выполняются в браузере через Pyodide. После их изменения запустите `python tools/build.py`.

### Лицензии
- PyMuPDF / MuPDF: **AGPL-3.0** или коммерческая лицензия Artifex ([исходный код](https://github.com/pymupdf/PyMuPDF))
- Pyodide: MPL-2.0 ([исходный код](https://github.com/pyodide/pyodide))
- Остальные библиотеки: см. `vendor/lib/`; шрифты: см. `vendor/fonts/`
