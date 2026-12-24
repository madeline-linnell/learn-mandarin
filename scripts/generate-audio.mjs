import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const apiKey = process.env.GOOGLE_TTS_API_KEY;
if (!apiKey) {
  throw new Error('Set GOOGLE_TTS_API_KEY (GitHub Actions secret or local environment) before generating audio.');
}

const root = process.cwd();
const outputDirectory = path.join(root, 'audio-generated');
const dataset = JSON.parse(await readFile(path.join(root, 'data.json'), 'utf8'));
const overview = JSON.parse(await readFile(path.join(root, 'audio-overview.json'), 'utf8'));

if (!dataset || !overview )
{
  throw new Error('Set dataset or overview json files before generating audio.');
}

const clips = [];

for (const word of dataset.vocabulary) {
  clips.push({ key: `vocab-${word.unit}-${word.id}`, text: word.traditional, languageCode: 'cmn-TW', voice: 'cmn-TW-Standard-A' });
}

for (const quiz of dataset.dialogue_quizzes) {
  const promptText = quiz.prompt_en
    .replace(/^You hear(?: in English)?:?\s*/, '')
    .replace(/ How do you respond in Chinese\?/, '')
    .replace(/ Choose the correct response in Chinese\./, '')
    .replace(/ Select the appropriate Chinese response\./, '')
    .replace(/ How do you reply in Chinese\?/, '')
    .replace(/ Translate to Chinese\./, '')
    .replace(/ How do you say this in Traditional Chinese\?/, '')
    .replace(/^['“]/, '').replace(/['”]$/, '');
  const isChinesePrompt = quiz.type.includes('chinese');
  clips.push({
    key: `quiz-prompt-${quiz.id}`,
    text: isChinesePrompt ? quiz.audio_text_zh_trad : promptText,
    languageCode: isChinesePrompt ? 'cmn-TW' : 'en-GB',
    voice: isChinesePrompt ? 'cmn-TW-Standard-A' : 'en-GB-Standard-A'
  });
  clips.push({ key: `quiz-answer-${quiz.id}`, text: quiz.correct_answer_zh_trad, languageCode: 'cmn-TW', voice: 'cmn-TW-Standard-A' });
}

overview.forEach((segment, index) => clips.push({
  key: `overview-${index + 1}`,
  text: segment.text,
  languageCode: 'en-GB',
  voice: 'en-GB-Standard-A'
}));

const totalCharacters = Object.values(clips ?? {}).reduce((sum, clip) => {
  const textLength = clip?.text?.length ?? 0;
  return sum + textLength;
}, 0);

const maxCharactersPerBuild = 8000;
if (totalCharacters > maxCharactersPerBuild) {
  throw new Error(`This audio set is ${totalCharacters} characters; the per-build free-use guard is ${maxCharactersPerBuild}.`);
}

await mkdir(outputDirectory, { recursive: true });
const manifest = {};

if ( !clips.entries() )
{
  throw new Error('No entries for audio clips to process.');
}

response = []
try {
  for (const [index, clip] of clips.entries()) {
    const filename = `${clip.key}.mp3`;
    const response = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        input: { text: clip.text },
        voice: { languageCode: clip.languageCode, name: clip.voice },
        audioConfig: { audioEncoding: 'MP3', speakingRate: 0.9 }
      })
    });
    
    const result = await response.json();
    if ( typeof result !== 'undefined' || ! result ) {
      await writeFile(path.join(outputDirectory, filename), Buffer.from(result.audioContent, 'base64'));
      manifest[clip.key] = `./audio-generated/${filename}`;
      console.log(`Generated ${index + 1}/${clips.length}: ${clip.key}`);
    }
  }
  
  await writeFile(path.join(outputDirectory, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Generated ${clips.length} clips (${totalCharacters} input characters) with Google Standard voices.`);

}
catch (err) {
  response.status(500).json({ message: err.message || "Something went wrong." });
}
