import { posix } from 'node:path';
import { runInNewContext } from 'node:vm';
import { readFlow } from './maestro-flows.mjs';

const indentOf = (line) => line.search(/\S/);

const scalar = (text) => {
  const quoted = /^(['"])(.*)\1$/.exec(text);
  if (quoted) return quoted[2].replaceAll("''", "'");
  if (text === 'true' || text === 'false') return text === 'true';
  return text;
};

const parseBlock = (lines) => {
  if (lines.length === 0) return null;
  const indent = indentOf(lines[0]);
  const starts = lines.flatMap((line, index) => (indentOf(line) === indent ? [index] : []));
  const blocks = starts.map((start, rank) => lines.slice(start, starts[rank + 1]));

  if (lines[0].trimStart().startsWith('- ')) {
    return blocks.map(([first, ...rest]) => parseBlock([first.replace('- ', '  '), ...rest]));
  }
  if (!/^\s*\w+:(\s|$)/.test(lines[0])) return scalar(lines[0].trim());
  return Object.fromEntries(
    blocks.map(([first, ...rest]) => {
      const [, key, value] = /^\s*(\w+):\s*(.*)$/.exec(first);
      return [key, value === '' ? parseBlock(rest) : scalar(value)];
    }),
  );
};

export const commandsOf = (flow) =>
  parseBlock(
    (readFlow(flow).split('\n---\n')[1] ?? '').split('\n').filter((line) => line.trim() !== ''),
  ) ?? [];

export const entryOf = (flow) =>
  commandsOf(flow).find((command) => !command.setLocation)?.runFlow?.file;

const evaluate = (value, env) => {
  const expression = typeof value === 'string' && /^\$\{(.*)\}$/.exec(value);
  return expression ? runInNewContext(expression[1], { ...env }) : value;
};

const targetOf = (selector) =>
  typeof selector === 'string' ? selector : (selector.id ?? selector.text);

const shows = (screen, selector) => {
  const pattern = new RegExp(`^(${targetOf(selector)})$`);
  return screen.some((element) => pattern.test(element));
};

export const playFlow = (flow, { env: givenEnv = {}, device }) => {
  const played = [];

  const play = (commands, directory, env) => {
    for (const command of commands) {
      const [name, options] =
        typeof command === 'string' ? [command, {}] : Object.entries(command)[0];

      if (name === 'runFlow') {
        const { when = {}, file, commands: inline, env: added = {} } = options;
        if (when.platform && when.platform !== device.platform) continue;
        if ('true' in when && !evaluate(when.true, env)) continue;
        if (when.visible && !shows(device.screen(), when.visible)) continue;
        if (!file) {
          play(inline, directory, env);
          continue;
        }
        const path = posix.join(directory, file);
        played.push({ name, target: path });
        play(commandsOf(path), posix.dirname(path), { ...env, ...added });
        continue;
      }

      const selector = name === 'extendedWaitUntil' ? options.visible : options;
      const needsElement = ['tapOn', 'extendedWaitUntil', 'assertVisible'].includes(name);
      if (needsElement && !shows(device.screen(), selector)) {
        if (options.optional || selector.optional) continue;
        throw new Error(`${flow}: ${name} ${targetOf(selector)} absent de l'écran`);
      }
      played.push({ name, target: needsElement ? targetOf(selector) : evaluate(options, env) });
      device.apply(name, needsElement ? targetOf(selector) : options);
    }
  };

  play(commandsOf(flow), posix.dirname(flow), givenEnv);
  return played;
};
