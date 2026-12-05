import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

const commit = git(['rev-parse', 'HEAD']);
if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('unexpected git commit: ' + commit);
const publishTimestamp = Number(git(['show', '-s', '--format=%ct', 'HEAD']));
const icon = readFileSync(resolve(root, 'icon.svg'));
const iconDataUrl = 'data:image/svg+xml;base64,' + icon.toString('base64');
if (iconDataUrl.length > 32 * 1024) throw new Error('inline icon exceeds the 32 KiB index limit');

const repository = 'https://github.com/LanBR-DG/dsh-peak-price';
const index = {
  format: 1,
  title: { en: 'LanBR-DG DSH plugins', zh: 'LanBR-DG DSH 插件' },
  plugins: [
    {
      name: pkg.name,
      title: { en: 'DeepSeek price hours', zh: 'DeepSeek 峰谷价' },
      description: {
        en: 'Shows whether DeepSeek API pricing is in the peak or off-peak window, with a countdown to the next switch, in the Session header. Pure local calculation; holiday data for 2026-2027.',
        zh: '在 DSH 会话标题栏右上角显示 DeepSeek 当前是高峰价还是低谷价（空闲 5 折），并倒计时到下次切换。纯本地判断，节假日数据覆盖 2026–2027。',
      },
      icon: iconDataUrl,
      author: 'LanBR-DG',
      homepage: repository + '#readme',
      repository: { url: repository },
      versions: [
        {
          version: pkg.version,
          publishTimestamp,
          source: { type: 'git', url: repository, commit },
          engines: { dsh: pkg.engines.dsh },
        },
      ],
    },
  ],
};

mkdirSync(resolve(root, 'market'), { recursive: true });
writeFileSync(resolve(root, 'market', 'index.json'), JSON.stringify(index, null, 2) + '\n');
console.log('market/index.json written for', pkg.name + '@' + pkg.version, 'commit', commit.slice(0, 7));
