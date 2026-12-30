// What Vercel runs for the talking and the accounts. It serves the pages itself, from public/, see vercel.json.
import { fromSettings } from '../server/index.js';

export default await fromSettings();
