# Mandarin, in good company

A mobile-friendly Mandarin study app for **Discover China Student Book One, Units 1–3**. It is a static site: HTML, CSS and vanilla JavaScript, with no package install or server-side runtime.

## Features

- Flashcards for all 71 dataset entries, with Traditional Chinese, Pinyin, English, Simplified Chinese, unit and category filters, pronunciation, and a session mastery counter.
- Six dialogue listening questions, with Chinese-to-Chinese and English-to-Chinese practice modes, answer feedback and explanations. Learners can replay both the prompt and the correct Mandarin answer.
- A seven-part English audio overview based on the dataset's “Why Mandarin Works Like Lego” outline.
- Responsive dashboard and keyboard controls for card flipping and navigation.

Audio is generated as static MP3 files by the official Google Cloud Text-to-Speech API using **Standard voices only**. The browser plays the generated files directly, so it does not need Web Speech support and does not make Google API requests. Audio is generated once per content version and cached by GitHub Actions.

## Configure Google Cloud TTS

The app uses `cmn-TW-Standard-A` for Mandarin and `en-GB-Standard-A` for English. Google lists Standard voices with up to 4 million free characters per month. Google requires billing to be enabled for the Cloud TTS API and charges for usage above the free allowance; the generator also stops if one build would synthesize more than 8,000 characters. The free tier is not a hard billing cap, so keep this Google project dedicated to this app and monitor its usage.

1. Create or select a Google Cloud project, enable the **Cloud Text-to-Speech API**, and enable billing.
2. Create an API key restricted to the Cloud Text-to-Speech API. Do not add it to source code or commit it.
3. In the GitHub repository, add an Actions secret named `GOOGLE_TTS_API_KEY`.
4. Run the Pages workflow, or push to `main`. It generates and caches the MP3s before deploying the site.

To generate the clips locally, set `GOOGLE_TTS_API_KEY` in your shell and run `node scripts/generate-audio.mjs`. The generated files go in `audio-generated/`, which is ignored by Git.

Until audio has been generated, the app displays a message with the setup instructions when an audio control is pressed.

## Run locally

Because the app fetches `data.json`, serve the folder over HTTP instead of opening `index.html` as a file. For example, with Python installed:

```sh
python -m http.server 8000
```

Then visit <http://localhost:8000>.

## Publish with GitHub Pages

1. Add the `GOOGLE_TTS_API_KEY` Actions secret as described above.
2. Push these files to the `main` branch of a GitHub repository.
3. In **Settings → Pages → Build and deployment**, choose **GitHub Actions** as the source.
4. The workflow in `.github/workflows/pages.yml` publishes the root directory on each push to `main`. The published URL appears in the workflow deployment summary and Pages settings.

## Data files

- `data.json` is the runtime source for vocabulary, dialogue quizzes and overview metadata.
- `data.csv` is the companion vocabulary export for spreadsheet and flashcard-tool use.

The original source files were named `discover_china_units_1_3_complete_dataset.json` and `discover_china_vocab_units_1_3.csv`.
