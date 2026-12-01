# HDR Doc Control Checker

A browser app for building a drawing register from Revit and AutoCAD PDFs. Processing runs in the browser. The app serves PDF.js, the OCR worker and the English OCR model from the same origin.

## Build the portable Windows app in Visual Studio

1. On the build PC, use Visual Studio 2022 or later with the **Node.js development** workload and Node.js 22.13 or later on PATH.
2. Open `Doc_Control_Checker.sln`, select **Release**, then choose **Build > Build Solution**. The initial build downloads the locked npm dependencies, Electron and the packaging tools.
3. Copy **`release/HDR_Doc_Control_Checker_x64.exe`** to the user's desktop. Give them this file on its own.

On Windows 10 or 11 x64, double-click the EXE to open the app. Chromium, the PDF engine and the English OCR model are bundled, so users can work offline without installing Node.js, a browser runtime, Tesseract or a PDF reader. The EXE extracts its app files to a temporary folder on launch. Saved title-block templates are kept in the user's local application profile. To move a template between users, use **Export JSON** and **Import JSON**.

From a terminal on the build PC, the equivalent commands are:

```powershell
npm ci
npm run desktop:build
```

For a developer preview, select **Debug** and build, then start the project without debugging. The terminal equivalent is `npm run build` followed by `npm run desktop:start`.

## Run the browser version locally

Install Node.js 22.13 or later. From this repository, run:

```sh
npm ci
npm run dev
```

Open the address printed by Vite in Edge or Chrome. The install prepares the PDF and OCR assets from the locked npm packages.

To build and preview the static site:

```sh
npm run build
npm run preview
```

Deploy the contents of `dist/` on an internal static web server. Serve the app over HTTP or HTTPS so the browser can load its workers and language data.

## Create a drawing register

1. Add one or more drawing PDFs. A combined PDF produces one row per page.
2. Preview a representative sheet. Select **Drawing number**, **Drawing title**, **Revision** or **Status / suitability**, then drag a box tightly around the field value. Use the zoom controls as needed.
3. Name the template and select **Save template** to keep it in this browser. **Export JSON** and **Import JSON** let you share layouts or retain more than one.
4. Select **Extract drawing data**. The app tries embedded text, available positioned AutoCAD SHX comments, and then OCR of a cropped field when the text is missing or fails basic validation.
5. Click a field's source to locate the capture box, review OCR and missing values, and correct the register before exporting CSV. An edited cell retains its original source label in the export.

Use a batch with a common title-block layout. Capture boxes use fractions of the displayed sheet width and height, so they can follow proportional layouts. Apply a separate template if a different paper size, orientation or title-block position moves the fields. Each run applies one template across the selected files. Password-protected PDFs require an unlocked copy. Register edits stay in the current tab until exported.

## Open-source references

The drawing register and template workflow were implemented for this project. [Solvey Image to Text](https://github.com/SolveyOfficial/image-to-text) and [pdfextract](https://github.com/tobilg/pdfextract) informed the browser PDF and OCR approach. [PDF Text Extraction Tool](https://github.com/qsmaincontractor-tech/pdf-indetification) was a reference for capture boxes and batch review.

The app uses [PDF.js](https://github.com/mozilla/pdf.js), [Tesseract.js](https://github.com/naptha/tesseract.js) and the [English OCR model](https://github.com/naptha/tessdata). The build includes third-party notices in `dist/engines/notices/`, plus the notices shipped with PDF.js assets.
