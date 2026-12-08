import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";

const config = loadConfig();

const app = buildApp({
  summarizer: config.summarizer,
  defaultFirmContactLine: config.firmContactLine,
  defaultOnNoUpdates: config.onNoUpdates,
});

app.listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(
    `BriefCase backend listening on :${config.port} (summarizer=${config.summarizer.name})`,
  );
});
