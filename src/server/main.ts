import { createApp } from './http.ts';
import { Store } from './store.ts';

const port = Number(process.env.PORT ?? 3000);
const dataDir = process.env.DATA_DIR?.trim() || undefined;
const store = new Store({ dataDir });
store.load();

const app = createApp({ store });
const listening = await app.listen(port);
console.log(
  `Scacchi dei Discepoli in ascolto sulla porta ${listening}${dataDir ? ` (dati in ${dataDir})` : ''}`,
);
if (store.size > 0) console.log(`Riprese ${store.size} partite dal disco`);

const shutdown = async () => {
  store.flush();
  await app.close();
  process.exit(0);
};
process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());
process.on('unhandledRejection', (error) => console.error('Promessa non gestita:', error));
