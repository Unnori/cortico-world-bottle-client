// I6 Override (Bottle Companion Voice): intentionally addresses the user as "伙伴" per AGENTS.md.
import { pick } from 'cortico/core/language.ts';
import { BOTTLE_EVENTS } from './events.ts';
import { describeTools, type WorldDefinition } from 'cortico/world.ts';
import { BOTTLE_DEFAULTS, type BottleConfigSection } from './config.ts';
import { BOTTLE_TOOL_DECLS, BOTTLE_HEADLESS_TOOL_DECLS } from './tools.ts';
import { soundOptions } from './sound.ts';
import { BottleWorld } from './world.ts';

export const BOTTLE: WorldDefinition<BottleConfigSection> = {
  id: 'bottle',
  label: '漂流瓶',
  configOptions: (kind, language) => kind === 'bottle-sound-incoming' || kind === 'bottle-sound-reply'
    ? soundOptions(kind === 'bottle-sound-incoming' ? 'incoming' : 'reply')
      .map(item => ({
        value: item.id,
        label: (item.kind === 'shared' ? pick(language, { zh: '通用 · ', en: 'Shared · ' }) : '') + item.label,
      })) : [],
  defaults: () => ({ ...BOTTLE_DEFAULTS }),
  create: (ctx) => new BottleWorld(ctx, { botName: ctx.botName || '它' }),
  describe: {
    tools: describeTools([...BOTTLE_TOOL_DECLS, ...BOTTLE_HEADLESS_TOOL_DECLS], {
      bottle_query_doodles: {
        zh: '查看可用于信纸装饰的内置与自定义图案目录。',
        en: 'Lists built-in and custom stationery doodle IDs available for decorating letters.',
      },
      bottle_write: {
        zh: '起草正文不超过 120 字的信，内容与形式自由，信题可选；仍保护隐私，寄不寄由伙伴决定。',
        en: 'Drafts a letter of at most 120 characters into the partner\'s mailbox page. Never sends it.',
      },
      bottle_catch: {
        zh: '捞一只瓶子，回执仅含署名、已有标题和额度。无头开启时，桌宠所捞原文另走自动共读事件，先分享感想，正文转述按设置，可起草但本轮禁寄。',
        en: 'Fishes a bottle; receipt contains metadata only. Headless bot catches queue a separate reading event: share thoughts and relay text only according to the configured setting, optionally draft, never send in that turn.',
      },
      bottle_reply: {
        zh: '给当前授权那封起草回信。无头自动共读先分享感想，正文转述按设置，可起草手动稿，本轮禁寄；单独读信不授权回信。伙伴明确要求时也可指定原信。Controller 新稿同样手动确认；桌面定时稿保留原约定。',
        en: 'Drafts a body-only answer to the letter the partner just opened; the mailbox keeps track of the target. Desktop requires that turn; headless mode accepts an explicit target and creates a manual draft.',
      },
      bottle_note: {
        zh: '仅在伙伴邀请时，给已收到回信的往来起草 1—40 字小纸条；寄不寄由伙伴确认。',
        en: 'Drafts a 1–40 character short note for a replied letter only when invited by the partner; sending requires partner confirmation.',
      },
      bottle_mailbox: {
        zh: '查看信箱目录，回信显示已共读次数或尚未共读；只列元信息，不含正文，查看不增加次数。',
        en: 'Lists mailbox metadata and recorded shared-reading counts for replies, without bodies or changing the counts.',
      },
      bottle_save_translation: {
        zh: '仅在伙伴请求翻译外部来信的当轮，提交纯净译文存入本机信箱缓存，不覆盖原信。',
        en: 'Saves a clean local translation only during a partner-initiated translation turn without altering the original letter.',
      },
      bottle_star_memory: {
        zh: '查看并重读伙伴在星笺匣中逐封授权的完整往来；未授权内容不可访问。',
        en: 'Lists and re-reads full starred correspondence explicitly authorized per letter by the partner.',
      },
      bottle_wake_choice: {
        zh: '明确暂不写信、打捞或提醒并记录原因；人的拒绝当天不再催，暂停持续到手动恢复。',
        en: 'Records a choice not to write, catch, or remind; honors partner refusal and persistent pauses.',
      },
      bottle_open_page: {
        zh: '在本机浏览器中打开漂流瓶信箱页面，只打开固定本机回环地址。',
        en: 'Opens the local loopback Bottle mailbox page in the system browser.',
      },
      bottle_read_letter: {
        zh: '仅无头模式：按信件 ID 或 held 读取本机信件正文；读信不授权回信或寄出。',
        en: 'Headless mode only: reads a local letter body by ID or held; reading does not authorize replying or sending.',
      },
      bottle_list_drafts: {
        zh: '仅无头模式：列出当前新信与回信草稿的 ID、版本、状态与寄出策略。',
        en: 'Headless mode only: lists active letter and reply drafts with their IDs, revisions, statuses, and send policies.',
      },
      bottle_view_draft: {
        zh: '仅无头模式：查看指定草稿的完整正文、版本与装饰，供发送前核对。',
        en: 'Headless mode only: inspects a draft\'s full body, revision, and stationery before confirmation.',
      },
      bottle_send_draft: {
        zh: '仅无头模式：按伙伴明确确认的草稿 ID 与版本号寄出草稿，不接受旧版本。',
        en: 'Headless mode only: sends a draft matching the exact draft ID and revision explicitly confirmed by the partner.',
      },
      bottle_rewrite_draft: {
        zh: '仅无头模式：按伙伴要求重写指定 ID 与版本的草稿，重写后版本号递增且不会自动寄出。',
        en: 'Headless mode only: rewrites a draft matching the exact ID and revision; increments revision without sending.',
      },
      bottle_discard_draft: {
        zh: '仅无头模式：按指定 ID 与版本放弃草稿，不影响手中待处理来信。',
        en: 'Headless mode only: discards a draft matching the exact ID and revision without affecting the held letter.',
      },
      bottle_manage_letter: {
        zh: '仅无头模式：按伙伴明确要求将当前手中信归海（return）或珍藏（keep）。',
        en: 'Headless mode only: returns the currently held letter to the sea or keeps it locally on explicit partner request.',
      },
    }),
    events: Object.entries(BOTTLE_EVENTS).map(([type, spec]) => ({ type, ...spec })),
  },
};
