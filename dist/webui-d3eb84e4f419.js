// This standalone browser bundle cannot import runtime modules. Bounds mirror wake-policy.ts;
// webui.test.js verifies the controls against that shared scheduler policy.
const WAKE_POLICIES = {
    write: { interval: 2, minHours: 2, maxHours: 24, dayLimit: 3, minLimit: 1, maxLimit: 24 },
    catch: { interval: 2, minHours: 2, maxHours: 24, dayLimit: 3, minLimit: 1, maxLimit: 24 },
    remind: { interval: 0.5, minHours: 0.5, maxHours: 1, dayLimit: 12, minLimit: 3, maxLimit: 20 },
};
const PANEL_ZH = {
    'panel.title': '去信箱看看',
    'panel.description': '写好的信、捞到的来信和等来的回音，都收在这里。',
    'panel.open': '打开信箱',
    'panel.loading': '正在找信箱…',
    'panel.unavailable': '信箱暂时没有打开，请重启漂流瓶 World 后再试。',
    'panel.error': '暂时没找到信箱，请稍后再试。',
    'panel.ready': '在浏览器中打开，寄不寄仍由你决定。',
    'panel.headerSyncFailed': ' 顶栏暂未同步，稍后会重试。',
    'panel.botName': '桌宠',
    'panel.feedbackLoading': '反馈收集 · 版本加载中',
    'panel.feedbackPrefix': '反馈收集 · ',
    'panel.feedbackVersionUnavailable': '版本暂不可用',
    'panel.feedbackTitle': '小问题、新想法，都可以留在这张便笺里。反馈时请带上当前 World 版本号。',
    'panel.wake.heading': '海边的邀请',
    'panel.wake.loading': '稍等',
    'panel.wake.intervalLabel': '最短间隔（小时）',
    'panel.wake.limitLabel': '每日上限（次）',
    'panel.wake.apply': '调整',
    'panel.wake.hoursError': '请填写 {min}—{max} 小时。',
    'panel.wake.limitError': '每日上限请填 {min}—{max} 次（整数）。',
    'panel.wake.help': '定时写信与打捞邀请随下次对话或其他消息带入，不单独唤醒；手动点击的邀请立即生效。写信、打捞默认每天各 3 次，间隔 2—24 小时并随机延长；待办提醒默认每天 12 次（可设 3—20 次），有待处理来信或待寄草稿时每 30—60 分钟轻声提醒。包含自动补试，手动邀请不占上限。配置页顶栏为快照，信箱页签每 5 秒读取本机状态；去海边同步按设置间隔，默认 10 分钟一次。',
    'panel.wake.saveError': '暂时没能保存，请稍后再试。',
    'panel.wake.write': '写信邀请',
    'panel.wake.catch': '打捞邀请',
    'panel.wake.remind': '待办提醒',
    'panel.wake.todayCount': ' · 今天邀请 {count}/{limit} 次',
    'panel.wake.resume': '恢复邀请',
    'panel.wake.pause': '暂停邀请',
    'panel.wake.status.completed': '已经处理',
    'panel.wake.status.deferred': '{bot}选择暂不做',
    'panel.wake.status.declined': '今天不再邀请',
    'panel.wake.status.paused': '已按伙伴的选择暂停',
    'panel.wake.status.uncompleted': '{bot}没有回应邀请…稍后再轻轻问一次。',
    'panel.wake.status.failed': '{bot}没有回应邀请…今天先不打扰了。',
    'panel.wake.status.cancelled': '条件变化，已取消',
    'panel.wake.status.interrupted': '重启中断，已延后',
    'panel.wake.activeQueuedRemind': '待办提醒已备好，等下次对话或其他消息时再带入。',
    'panel.wake.activeQueuedInvite': '定时邀请已备好，等下次对话或其他消息时再带入。',
    'panel.wake.activeRetry': '{bot}没有回应邀请…稍后再轻轻问一次。',
    'panel.wake.activePending': '已有一份邀请在等{bot}选择，写不写、捞不捞都由{bot}。',
    'panel.wake.reasonNoIdea': '{bot}暂时没有灵感，已选择暂不做；不算失败，也不补试',
    'panel.wake.reasonReminderDelivered': '提醒已送达，是否询问由{bot}决定',
    'panel.wake.reasonQueueFailed': '邀请未能送达，今天不再尝试',
    'panel.wake.lastWrite': '最近的写信邀请：{result}',
    'panel.wake.lastCatch': '最近的打捞邀请：{result}',
    'panel.wake.lastRemind': '最近的待办提醒：{result}',
    'panel.wake.idle': '有想说或想听的时候再做，小感受也值得写；不必为邀请勉强。',
    'panel.lan.heading': '把信箱带在身边',
    'panel.lan.subtitle': '手机扫一次码，就能随时翻信、确认寄出。',
    'panel.lan.accessHeading': '访问设置',
    'panel.lan.allowOther': '允许其他设备访问',
    'panel.lan.portLabel': '对外端口',
    'panel.lan.publicLabel': '对外地址 · 可选',
    'panel.lan.save': '保存访问设置',
    'panel.lan.addressHelp': '同一网络下通常留空；服务器部署时，填写手机可达的地址。',
    'panel.lan.restartHelp': '保存后重启漂流瓶 World 生效。本机入口不受影响。',
    'panel.lan.pairHeading': '设备配对',
    'panel.lan.pickLabel': '手机可达的地址',
    'panel.lan.showQr': '显示配对二维码',
    'panel.lan.hideQr': '收起二维码',
    'panel.lan.reset': '重置配对',
    'panel.lan.resetConfirm': '确认让旧配对失效',
    'panel.lan.warning': 'HTTP 裸端口会明文传输信件与配对凭据，使用风险需自行承担；公网建议使用 HTTPS。二维码是信箱钥匙，请勿分享。',
    'panel.lan.firewallHelp': '服务器需自行放行端口；这里不会改动防火墙或端口映射。',
    'panel.lan.qrAlt': '手机信箱配对二维码',
    'panel.lan.qrCaption': '用手机扫码，配对后会记住这台设备',
    'panel.lan.linkAria': '配对链接（请勿分享）',
    'panel.lan.linkSummary': '查看配对链接',
    'panel.lan.emptyTitle': '让信箱陪你走远一点',
    'panel.lan.emptyRunning': '选好地址，再显示二维码',
    'panel.lan.emptyOff': '开启访问并重启 World 后，即可扫码',
    'panel.lan.badgeUnavailable': '暂不可用',
    'panel.lan.badgeOn': '已开启',
    'panel.lan.badgeOff': '未开启',
    'panel.lan.waitRestart': '等待重启 World 后生效。',
    'panel.lan.noAddress': '尚无可用地址',
    'panel.lan.invalidSettings': '请检查端口（1—65535，避开 7797）和对外地址（仅支持 HTTP/HTTPS 根路径）。',
    'panel.lan.saved': '已保存，请重启漂流瓶 World 后扫码。',
    'panel.lan.saveFailed': '未能保存，请稍后重试。',
    'panel.lan.preparing': '正在准备配对码…',
    'panel.lan.revoked': '旧配对已失效，请重新扫码。',
    'panel.lan.noPairAddress': '未找到可用配对地址，请检查访问设置。',
    'panel.lan.pairFailed': '未能取得配对码，请稍后重试。',
    'panel.data.heading': '数据迁移与备份',
    'panel.data.checking': '正在检查本机保存方式…',
    'panel.data.check': '检查迁移状态',
    'panel.data.legend': '这次想带走什么',
    'panel.data.cat.letters': '信件与回信',
    'panel.data.cat.notes': '小纸条',
    'panel.data.cat.system': '系统来信',
    'panel.data.cat.drafts': '未寄草稿',
    'panel.data.cat.stars': '星标',
    'panel.data.cat.doodles': '自定义涂鸦',
    'panel.data.cat.fonts': '自定义字体与笔迹',
    'panel.data.cat.sounds': '自定义音效',
    'panel.data.cat.theme': '主题与背景',
    'panel.data.cat.preferences': '阅读与设备偏好',
    'panel.data.export': '导出备份',
    'panel.data.downloaded': '备份已下载，请妥善保管。',
    'panel.data.chooseBackup': '选择备份，先比较',
    'panel.data.compareAria': '导入前比较',
    'panel.data.savedSummary': '本机保留的迁移与覆盖前备份',
    'panel.data.help': '备份含明文正文，请勿随意转发。内置音效不重复打包；只存在手机或浏览器里的自选音效，请先在那台设备的信箱中点「收集本设备素材」。',
    'panel.data.working': '正在处理，请稍候…',
    'panel.data.failed': '没有完成，原有数据仍保留。',
    'panel.data.downloading': '正在下载备份 {pct}%',
    'panel.data.statusSqlite': '当前使用 SQLite，信件共 {total} 封{migration}{retained}',
    'panel.data.migrated': '；旧版 {files} 份数据已迁入，迁移前备份已保留',
    'panel.data.retainedSources': '；少量旧文件尚未清理，当前以数据库为准。',
    'panel.data.backupMigration': '迁移前备份',
    'panel.data.backupReplace': '覆盖前备份',
    'panel.data.download': '下载',
    'panel.data.delete': '删除',
    'panel.data.deleteConfirm': '再次点击，删除这份备份',
    'panel.data.deleted': '这份本机备份已删除，当前信册未改动。',
    'panel.data.noBackups': '这里还没有保留的备份。',
    'panel.data.savedSounds': '已保存的自定义音效',
    'panel.data.useIncoming': '用于桌面来信',
    'panel.data.useReply': '用于桌面回信',
    'panel.data.soundApplied': '已用于下一次桌面提示，网页设备设置不变。',
    'panel.data.statusError': '无法读取保存状态，原数据未改动。',
    'panel.data.tooLarge': '请选择不超过 128 MiB 的备份。',
    'panel.data.reading': '正在读取备份 {pct}%',
    'panel.data.checked': '文件已检查，尚未导入。请在下方选择使用哪份数据。',
    'panel.data.compareHeading': '先看看两份信册',
    'panel.data.colCount': '信件数量',
    'panel.data.colCurrent': '本机现有',
    'panel.data.colIncoming': '备份带来',
    'panel.data.rowSent': '寄出的信',
    'panel.data.rowReceived': '收到的信',
    'panel.data.rowReply': '收到的回信',
    'panel.data.rowSystem': '系统来信',
    'panel.data.rowTotal': '合计',
    'panel.data.included': '这次包含：{list}',
    'panel.data.listSep': '、',
    'panel.data.replaceHelp': '替换只影响备份包含的类别。正在处理的信件会保留；本机有草稿时不能用替换撤销原稿。',
    'panel.data.backupBeforeReplace': '替换前，先备份将被替换的数据',
    'panel.data.cancelImport': '保留本机，不导入',
    'panel.data.cancelled': '已保留本机数据，没有导入。',
    'panel.data.merge': '合并，本机已有优先',
    'panel.data.replace': '使用备份，替换所选类别',
};
const PANEL_EN = {
    'panel.title': 'Visit your mailbox',
    'panel.description': 'Your drafts, found letters and replies are waiting here.',
    'panel.open': 'Open mailbox',
    'panel.loading': 'Finding your mailbox…',
    'panel.unavailable': 'The mailbox is not running. Restart the Bottle World and try again.',
    'panel.error': 'Could not find the mailbox. Please try again shortly.',
    'panel.ready': 'Opens in your browser. You still decide whether to send each letter.',
    'panel.headerSyncFailed': ' Header sync failed; retrying shortly.',
    'panel.botName': 'the companion',
    'panel.feedbackLoading': 'Feedback · loading version',
    'panel.feedbackPrefix': 'Feedback · ',
    'panel.feedbackVersionUnavailable': 'Version unavailable',
    'panel.feedbackTitle': 'Share a problem or an idea, with your current World version.',
    'panel.wake.heading': 'Seaside invitations',
    'panel.wake.loading': 'Loading',
    'panel.wake.intervalLabel': 'Minimum interval (hours)',
    'panel.wake.limitLabel': 'Daily limit',
    'panel.wake.apply': 'Apply',
    'panel.wake.hoursError': 'Enter {min}–{max} hours.',
    'panel.wake.limitError': 'Enter an integer from {min} to {max}.',
    'panel.wake.help': 'Scheduled writing/catching invitations join the next conversation or other event without waking on their own. Manual invitations remain immediate. Writing/catching default to 3/day, with a randomized 2–24 hour minimum. Reminders default to 12/day (3–20), every 30–60 minutes only while incoming mail or unsent drafts remain. Retries count; manual invitations are separate. This tab reads local status every 5 seconds; sea synchronization follows your configured interval, 10 minutes by default.',
    'panel.wake.saveError': 'Could not save. Please retry.',
    'panel.wake.write': 'Writing',
    'panel.wake.catch': 'Catching',
    'panel.wake.remind': 'Reminders',
    'panel.wake.todayCount': ' · {count}/{limit} today',
    'panel.wake.resume': 'Resume',
    'panel.wake.pause': 'Pause',
    'panel.wake.status.completed': 'Completed',
    'panel.wake.status.deferred': 'Deferred by {bot}',
    'panel.wake.status.declined': 'Declined for today',
    'panel.wake.status.paused': 'Paused by the partner',
    'panel.wake.status.uncompleted': 'No response from {bot}; one bounded retry',
    'panel.wake.status.failed': 'No response from {bot}; stopped for today',
    'panel.wake.status.cancelled': 'Conditions changed',
    'panel.wake.status.interrupted': 'Interrupted by restart; delayed',
    'panel.wake.activeQueuedRemind': 'Reminder ready for the next conversation or event; does not wake on its own.',
    'panel.wake.activeQueuedInvite': 'Scheduled invitation ready for the next conversation or event; does not wake on its own.',
    'panel.wake.activeRetry': 'No response from {bot} in the last turn; one retry is scheduled.',
    'panel.wake.activePending': 'One invitation is waiting for {bot}. It may still decline.',
    'panel.wake.reasonNoIdea': 'No inspiration right now; {bot} voluntarily deferred, not a failure or retry',
    'panel.wake.reasonReminderDelivered': 'Reminder delivered; {bot} chooses whether to ask',
    'panel.wake.reasonQueueFailed': 'Could not deliver; stopped for today',
    'panel.wake.lastWrite': 'Last writing invitation: {result}',
    'panel.wake.lastCatch': 'Last catching invitation: {result}',
    'panel.wake.lastRemind': 'Last reminder: {result}',
    'panel.wake.idle': 'An invitation, not an obligation. No letter is better than filler.',
    'panel.lan.heading': 'Take your mailbox with you',
    'panel.lan.subtitle': 'Scan once to read letters and approve sending on your phone.',
    'panel.lan.accessHeading': 'Access settings',
    'panel.lan.allowOther': 'Allow other devices',
    'panel.lan.portLabel': 'External port',
    'panel.lan.publicLabel': 'Public address · optional',
    'panel.lan.save': 'Save access settings',
    'panel.lan.addressHelp': 'Usually leave blank on the same network. For a server, enter an address reachable from your phone.',
    'panel.lan.restartHelp': 'Restart Bottle World after saving. Local access stays available.',
    'panel.lan.pairHeading': 'Pair a device',
    'panel.lan.pickLabel': 'Address reachable from your phone',
    'panel.lan.showQr': 'Show pairing QR code',
    'panel.lan.hideQr': 'Hide QR code',
    'panel.lan.reset': 'Reset pairing',
    'panel.lan.resetConfirm': 'Confirm revocation',
    'panel.lan.warning': 'HTTP sends letters and pairing credentials unencrypted, at your own risk. Use HTTPS on public networks. Keep your QR code private.',
    'panel.lan.firewallHelp': 'Allow the port on your server. Firewall and port forwarding are not changed automatically.',
    'panel.lan.qrAlt': 'Mailbox pairing QR code',
    'panel.lan.qrCaption': 'Scan with your phone. This device will be remembered.',
    'panel.lan.linkAria': 'Private pairing link',
    'panel.lan.linkSummary': 'View pairing link',
    'panel.lan.emptyTitle': 'Keep your mailbox close',
    'panel.lan.emptyRunning': 'Choose an address, then show the QR code',
    'panel.lan.emptyOff': 'Enable access and restart World to pair',
    'panel.lan.badgeUnavailable': 'Unavailable',
    'panel.lan.badgeOn': 'Listening',
    'panel.lan.badgeOff': 'Off',
    'panel.lan.waitRestart': 'Restart World to apply.',
    'panel.lan.noAddress': 'No address available',
    'panel.lan.invalidSettings': 'Check the port (1–65535, excluding 7797) and HTTP/HTTPS root address.',
    'panel.lan.saved': 'Saved. Restart Bottle World, then scan.',
    'panel.lan.saveFailed': 'Could not save. Please retry.',
    'panel.lan.preparing': 'Preparing a pairing code…',
    'panel.lan.revoked': 'Old pairings revoked. Scan again.',
    'panel.lan.noPairAddress': 'No pairing address available. Check access settings.',
    'panel.lan.pairFailed': 'Could not obtain a pairing code. Please retry.',
    'panel.data.heading': 'Data migration and backup',
    'panel.data.checking': 'Checking local storage…',
    'panel.data.check': 'Check migration',
    'panel.data.legend': 'Choose what to back up',
    'panel.data.cat.letters': 'Letters and replies',
    'panel.data.cat.notes': 'Short notes',
    'panel.data.cat.system': 'System letters',
    'panel.data.cat.drafts': 'Unsent drafts',
    'panel.data.cat.stars': 'Stars',
    'panel.data.cat.doodles': 'Custom doodles',
    'panel.data.cat.fonts': 'Custom fonts and assignments',
    'panel.data.cat.sounds': 'Custom sounds',
    'panel.data.cat.theme': 'Theme and background',
    'panel.data.cat.preferences': 'Reading and device preferences',
    'panel.data.export': 'Export backup',
    'panel.data.downloaded': 'Backup downloaded. Keep it private.',
    'panel.data.chooseBackup': 'Choose backup and compare',
    'panel.data.compareAria': 'Compare before import',
    'panel.data.savedSummary': 'Saved migration and replacement backups',
    'panel.data.help': 'Backups contain plaintext letters. Built-in sounds are excluded. First collect browser-only custom sounds from the mailbox on that device.',
    'panel.data.working': 'Working…',
    'panel.data.failed': 'Could not complete. Existing data is preserved.',
    'panel.data.downloading': 'Downloading backup {pct}%',
    'panel.data.statusSqlite': 'Using SQLite. Letters: {total}{migration}{retained}',
    'panel.data.migrated': '; migrated {files} source files; original backup retained',
    'panel.data.retainedSources': '; some old files remain; the database is authoritative.',
    'panel.data.backupMigration': 'Before migration',
    'panel.data.backupReplace': 'Before replacement',
    'panel.data.download': 'Download',
    'panel.data.delete': 'Delete',
    'panel.data.deleteConfirm': 'Click again to delete this backup',
    'panel.data.deleted': 'Saved backup deleted. Current letters are unchanged.',
    'panel.data.noBackups': 'No saved backups.',
    'panel.data.savedSounds': 'Saved custom sounds',
    'panel.data.useIncoming': 'Use for desktop incoming',
    'panel.data.useReply': 'Use for desktop replies',
    'panel.data.soundApplied': 'Applied to future desktop notifications. Browser settings are unchanged.',
    'panel.data.statusError': 'Could not read storage status. Existing data is unchanged.',
    'panel.data.tooLarge': 'Choose a backup under 128 MiB.',
    'panel.data.reading': 'Reading backup {pct}%',
    'panel.data.checked': 'File checked. Nothing imported yet. Choose how to use it below.',
    'panel.data.compareHeading': 'Compare the two letterbooks',
    'panel.data.colCount': 'Letter count',
    'panel.data.colCurrent': 'Current',
    'panel.data.colIncoming': 'In backup',
    'panel.data.rowSent': 'Sent',
    'panel.data.rowReceived': 'Received',
    'panel.data.rowReply': 'Replies',
    'panel.data.rowSystem': 'System',
    'panel.data.rowTotal': 'Total',
    'panel.data.included': 'Included: {list}',
    'panel.data.listSep': ', ',
    'panel.data.replaceHelp': 'Replacement affects only included categories. Active letters remain protected; existing drafts must be handled first.',
    'panel.data.backupBeforeReplace': 'Save the current data before replacement',
    'panel.data.cancelImport': 'Keep current, cancel import',
    'panel.data.cancelled': 'Current data kept. Nothing imported.',
    'panel.data.merge': 'Merge, keep existing records',
    'panel.data.replace': 'Replace included categories',
};
function formatMessage(template, vars) {
    if (!vars)
        return template;
    return template.replace(/\{([A-Za-z0-9_.-]+)\}/g, (raw, name) => {
        if (!Object.prototype.hasOwnProperty.call(vars, name))
            return raw;
        const val = vars[name];
        return val === undefined || val === null ? raw : String(val);
    });
}
function mergeClientLocale(base, overlay) {
    const merged = { ...base };
    if (!overlay || typeof overlay !== 'object')
        return merged;
    for (const [key, val] of Object.entries(overlay)) {
        if (Object.prototype.hasOwnProperty.call(base, key) && typeof val === 'string' && val.trim()) {
            merged[key] = val;
        }
    }
    return merged;
}
/** Only HTTP(S) mailbox roots supplied by this World may be opened. */
export function mailboxUrl(value) {
    if (typeof value !== 'string')
        return null;
    try {
        const url = new URL(value);
        return ['http:', 'https:'].includes(url.protocol) &&
            !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash
            ? url.href : null;
    }
    catch {
        return null;
    }
}
export function reachableMailbox(links, hostname) {
    const urls = links.map(link => mailboxUrl(link.href)).filter((url) => !!url);
    const local = (host) => ['127.0.0.1', 'localhost', '[::1]'].includes(host);
    if (!hostname || local(hostname))
        return urls.find(url => local(new URL(url).hostname)) ?? urls[0] ?? null;
    return urls.find(url => new URL(url).hostname === hostname) ?? urls.find(url => !local(new URL(url).hostname)) ?? null;
}
// Browser-observed tokens only; never import the host's internal theme module.
export const HOST_THEME_KEYS = ['paper', 'sheet', 'sheet-2', 'sheet-3', 'ink', 'ink-soft', 'line', 'line-strong', 'accent', 'on-accent', 'ink-blue', 'ok', 'warn', 'danger'];
export async function captureHostTheme(ctx) {
    const view = ctx.root.ownerDocument.defaultView;
    if (!view?.getComputedStyle)
        return null;
    const response = await view.fetch('/api/theme', { credentials: 'same-origin', signal: ctx.signal });
    if (!response.ok)
        throw new Error('Host theme unavailable');
    const payload = await response.json(), theme = payload.theme ?? payload;
    const style = view.getComputedStyle(ctx.root), palette = {};
    for (const key of HOST_THEME_KEYS) {
        const value = style.getPropertyValue('--' + key).trim();
        if (/^#[0-9a-f]{6}$/i.test(value))
            palette[key] = value.toLowerCase();
    }
    if (!Object.keys(palette).length)
        throw new Error('Host colors unavailable');
    const scheme = style.colorScheme.trim();
    const appearance = scheme === 'dark' || scheme === 'light' ? scheme : theme.mode === 'dark' || theme.mode === 'light' ? theme.mode : view.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    const selectedId = (typeof theme.selectedId === 'string' && theme.selectedId.trim()) || (typeof payload.defaultScheme === 'string' && payload.defaultScheme.trim()) || 'unknown';
    return { selectedId, appearance, palette, at: Date.now(), hostVersion: payload.hostVersion ?? 'unknown' };
}
export async function mountMailbox(ctx) {
    const zh = ctx.language === 'zh' || ctx.language === 'zh-Hant';
    const baseLocale = zh ? PANEL_ZH : PANEL_EN;
    let dict = mergeClientLocale(baseLocale);
    let lastOverlaySig = '';
    const msg = (key, vars) => formatMessage(dict[key] ?? baseLocale[key] ?? key, vars);
    const ui = ctx.ui;
    const card = ui.h('section', 'bottle-mailbox-entry');
    const copy = ui.h('div', 'bottle-mailbox-copy');
    const cardTitle = ui.h('h2', null, msg('panel.title'));
    const cardDesc = ui.h('p', null, msg('panel.description'));
    copy.append(cardTitle, cardDesc);
    let url = null;
    let opening = false;
    const button = ui.button(msg('panel.open'), { variant: 'primary', onClick: async () => {
            if (!url || ctx.signal.aborted || opening)
                return;
            opening = true;
            const target = url, view = ctx.root.ownerDocument.defaultView;
            const popup = view?.open('about:blank', '_blank');
            if (popup) {
                popup.opener = null;
                try {
                    const meta = popup.document.createElement('meta');
                    meta.name = 'referrer';
                    meta.content = 'no-referrer';
                    popup.document.head.append(meta);
                }
                catch { /* No content is opened yet. */ }
            }
            button.disabled = true;
            try {
                const snapshot = await captureHostTheme(ctx);
                if (snapshot && !ctx.signal.aborted)
                    await ctx.invoke('hostTheme', [snapshot]);
            }
            catch { /* Keep the previous theme snapshot or the built-in fallback. */ }
            finally {
                opening = false;
                if (ctx.signal.aborted)
                    popup?.close();
                else if (popup && !popup.closed)
                    popup.location.replace(target);
                else
                    view?.open(target, '_blank', 'noopener,noreferrer');
                if (!ctx.signal.aborted)
                    button.disabled = !url;
            }
        } });
    button.classList.add('bottle-open-mailbox');
    button.disabled = true;
    const note = ui.h('p', 'bottle-mailbox-note', msg('panel.loading'));
    let feedbackUrl = null;
    const feedback = ui.h('button', 'bottle-feedback', msg('panel.feedbackLoading'));
    feedback.type = 'button';
    feedback.disabled = true;
    feedback.title = msg('panel.feedbackTitle');
    feedback.onclick = () => {
        if (feedbackUrl && !ctx.signal.aborted)
            ctx.root.ownerDocument.defaultView?.open(feedbackUrl, '_blank', 'noopener,noreferrer');
    };
    card.append(copy, button, feedback, note);
    ctx.root.append(card);
    const invitations = ui.h('section', 'bottle-wake-controls');
    const wakeHeading = ui.h('h3', null, msg('panel.wake.heading'));
    invitations.append(wakeHeading);
    const controls = ['write', 'catch', 'remind'].map(action => {
        const policy = WAKE_POLICIES[action];
        const row = ui.h('div', 'bottle-wake-row');
        const label = ui.h('span');
        const toggle = ui.button(msg('panel.wake.loading'), { onClick: () => { void changeWake(action); } });
        toggle.disabled = true;
        const hoursLabel = ui.h('label', 'bottle-wake-interval', msg('panel.wake.intervalLabel'));
        const hours = ui.h('input');
        hours.type = 'number';
        hours.min = String(policy.minHours);
        hours.max = String(policy.maxHours);
        hours.step = action === 'remind' ? '0.01' : '1';
        hours.value = String(policy.interval);
        hoursLabel.append(hours);
        const limitLabel = ui.h('label', 'bottle-wake-interval', msg('panel.wake.limitLabel'));
        const limit = ui.h('input');
        limit.type = 'number';
        limit.min = String(policy.minLimit);
        limit.max = String(policy.maxLimit);
        limit.step = '1';
        limit.value = String(policy.dayLimit);
        limitLabel.append(limit);
        const save = ui.button(msg('panel.wake.apply'), { onClick: () => {
                const value = Number(hours.value);
                if (!Number.isFinite(value) || value < policy.minHours || value > policy.maxHours) {
                    outcome.textContent = msg('panel.wake.hoursError', { min: policy.minHours, max: policy.maxHours });
                    return;
                }
                const dayLimit = Number(limit.value);
                if (!Number.isInteger(dayLimit) || dayLimit < policy.minLimit || dayLimit > policy.maxLimit) {
                    outcome.textContent = msg('panel.wake.limitError', { min: policy.minLimit, max: policy.maxLimit });
                    return;
                }
                void changeWake(action, value, dayLimit);
            } });
        row.append(label, hoursLabel, limitLabel, save, toggle);
        invitations.append(row);
        return { action, label, toggle, hours, limit, save };
    });
    const wakeHelp = ui.h('p', 'bottle-wake-outcome', msg('panel.wake.help'));
    const outcome = ui.h('p', 'bottle-wake-outcome');
    invitations.append(wakeHelp, outcome);
    ctx.root.append(invitations);
    let wake = null;
    let changing = false;
    async function changeWake(action, hours, dayLimit) {
        if (!wake || changing || ctx.signal.aborted)
            return;
        changing = true;
        controls.forEach(item => { item.toggle.disabled = true; item.save.disabled = true; });
        const lane = wake.lanes[action];
        try {
            const result = await ctx.invoke('wake', hours === undefined
                ? [action, lane.paused || lane.declined || lane.failed ? 'resume' : 'pause'] : [action, 'interval', hours, dayLimit]);
            if (result?.ok === false)
                throw new Error(result.message);
            if (!ctx.signal.aborted)
                await refresh(true);
        }
        catch {
            if (!ctx.signal.aborted)
                outcome.textContent = msg('panel.wake.saveError');
        }
        finally {
            changing = false;
            if (!ctx.signal.aborted)
                controls.forEach(item => { item.toggle.disabled = !wake?.lanes[item.action]; item.save.disabled = !wake?.lanes[item.action]; });
        }
    }
    function renderWake() {
        const bot = msg('panel.botName');
        controls.forEach(({ action, label, toggle, hours, limit, save }) => {
            const lane = wake?.lanes[action];
            const name = msg(`panel.wake.${action}`);
            label.textContent = name + (lane ? msg('panel.wake.todayCount', { count: lane.count, limit: lane.dayLimit ?? WAKE_POLICIES[action].dayLimit }) : '');
            toggle.textContent = lane?.paused || lane?.declined || lane?.failed ? msg('panel.wake.resume') : msg('panel.wake.pause');
            save.textContent = msg('panel.wake.apply');
            toggle.disabled = !lane || changing;
            save.disabled = !lane || changing;
            if (ctx.root.ownerDocument.activeElement !== limit)
                limit.value = String(lane?.dayLimit ?? WAKE_POLICIES[action].dayLimit);
            if (ctx.root.ownerDocument.activeElement !== hours)
                hours.value = String(lane?.intervalHours ?? WAKE_POLICIES[action].interval);
        });
        const last = wake?.history.at(-1);
        const statusText = (result) => {
            const key = `panel.wake.status.${result}`;
            return Object.prototype.hasOwnProperty.call(baseLocale, key) ? msg(key, { bot }) : result;
        };
        const active = wake?.active;
        if (active) {
            outcome.textContent = active.phase === 'queued' && !active.manual
                ? msg(active.action === 'remind' ? 'panel.wake.activeQueuedRemind' : 'panel.wake.activeQueuedInvite')
                : active.phase === 'retry'
                    ? msg('panel.wake.activeRetry', { bot })
                    : msg('panel.wake.activePending', { bot });
            return;
        }
        const result = last?.result === 'deferred' && last.reason === 'no_idea'
            ? msg('panel.wake.reasonNoIdea', { bot })
            : last?.reason === 'reminder_delivered'
                ? msg('panel.wake.reasonReminderDelivered', { bot })
                : last?.reason === 'queue_failed'
                    ? msg('panel.wake.reasonQueueFailed')
                    : last ? statusText(last.result) : '';
        outcome.textContent = last
            ? msg(last.action === 'write' ? 'panel.wake.lastWrite' : last.action === 'catch' ? 'panel.wake.lastCatch' : 'panel.wake.lastRemind', { result })
            : msg('panel.wake.idle');
    }
    // Pairing is a separate human-only surface. Keep one selected QR visible.
    const lanCard = ui.h('section', 'bottle-lan-card');
    const lanHeader = ui.h('header', 'bottle-lan-header');
    const lanIntro = ui.h('div');
    const lanHeading = ui.h('h3', null, msg('panel.lan.heading'));
    const lanSub = ui.h('p', null, msg('panel.lan.subtitle'));
    lanIntro.append(lanHeading, lanSub);
    const lanBadge = ui.h('span', 'bottle-lan-badge');
    lanHeader.append(lanIntro, lanBadge);
    const lanBody = ui.h('div', 'bottle-lan-body');
    const settings = ui.h('section', 'bottle-lan-settings');
    const accessHeading = ui.h('h4', null, msg('panel.lan.accessHeading'));
    settings.append(accessHeading);
    const enabledLabel = ui.h('label', 'bottle-lan-toggle');
    const enabled = ui.h('input');
    enabled.type = 'checkbox';
    const allowSpan = ui.h('span', null, msg('panel.lan.allowOther'));
    enabledLabel.append(enabled, allowSpan);
    const portLabel = ui.h('label', 'bottle-lan-field', msg('panel.lan.portLabel'));
    const port = ui.h('input');
    port.type = 'number';
    port.min = '1';
    port.max = '65535';
    port.value = '7798';
    portLabel.append(port);
    const addressLabel = ui.h('label', 'bottle-lan-field', msg('panel.lan.publicLabel'));
    const address = ui.h('input');
    address.type = 'url';
    address.placeholder = 'http://192.168.1.10:7798/';
    addressLabel.append(address);
    let lanDirty = false, lanBusy = false, resetArmed = false;
    for (const input of [enabled, port, address])
        input.oninput = () => { lanDirty = true; };
    let lan;
    let pairingCards = [];
    let addressKey = '';
    let actionNote = '';
    const saveLan = ui.button(msg('panel.lan.save'), { onClick: () => { void saveAccess(); } });
    saveLan.classList.add('bottle-lan-save');
    const addressHelp = ui.h('p', 'bottle-lan-help', msg('panel.lan.addressHelp'));
    const restartHelp = ui.h('p', 'bottle-lan-help', msg('panel.lan.restartHelp'));
    settings.append(enabledLabel, portLabel, addressLabel, addressHelp, saveLan, restartHelp);
    const pairing = ui.h('section', 'bottle-lan-pairing');
    const pairHeading = ui.h('h4', null, msg('panel.lan.pairHeading'));
    pairing.append(pairHeading);
    const pickLabel = ui.h('label', 'bottle-lan-field', msg('panel.lan.pickLabel'));
    const pick = ui.h('select');
    pickLabel.append(pick);
    const qrList = ui.h('div', 'bottle-lan-qr-list');
    const lanActions = ui.h('div', 'bottle-lan-actions');
    const pairButton = ui.button(msg('panel.lan.showQr'), { variant: 'primary', onClick: () => {
            if (pairingCards.length) {
                pairingCards = [];
                drawPairing();
                return;
            }
            void showPairing(false);
        } });
    pairButton.classList.add('bottle-lan-reveal');
    const resetButton = ui.button(msg('panel.lan.reset'), { onClick: () => {
            if (!resetArmed) {
                resetArmed = true;
                resetButton.textContent = msg('panel.lan.resetConfirm');
                return;
            }
            void showPairing(true);
        } });
    pairButton.disabled = true;
    resetButton.disabled = true;
    lanActions.append(pairButton, resetButton);
    const lanNote = ui.h('p', 'bottle-lan-feedback');
    lanNote.setAttribute('role', 'status');
    pairing.append(pickLabel, qrList, lanActions, lanNote);
    lanBody.append(settings, pairing);
    const footer = ui.h('footer', 'bottle-lan-footer');
    const lanWarning = ui.h('p', 'bottle-lan-warning', msg('panel.lan.warning'));
    const lanFirewall = ui.h('p', 'bottle-lan-help', msg('panel.lan.firewallHelp'));
    footer.append(lanWarning, lanFirewall);
    lanCard.append(lanHeader, lanBody, footer);
    ctx.root.append(lanCard);
    pick.onchange = () => { actionNote = ''; drawPairing(); };
    function drawPairing() {
        qrList.replaceChildren();
        const item = pairingCards.find(row => new URL(row.url).origin === new URL(pick.value || 'http://localhost').origin);
        if (item) {
            const figure = ui.h('figure', 'bottle-lan-qr');
            const img = ui.h('img');
            img.src = item.qr;
            img.alt = msg('panel.lan.qrAlt');
            img.width = img.height = 224;
            const caption = ui.h('figcaption', null, msg('panel.lan.qrCaption'));
            const linkDetails = ui.h('details', 'bottle-lan-link');
            const link = ui.h('input');
            link.type = 'text';
            link.readOnly = true;
            link.value = item.url;
            link.setAttribute('aria-label', msg('panel.lan.linkAria'));
            link.onclick = () => link.select();
            linkDetails.append(ui.h('summary', null, msg('panel.lan.linkSummary')), link);
            figure.append(img, caption, linkDetails);
            qrList.append(figure);
        }
        else {
            const empty = ui.h('div', 'bottle-lan-empty');
            empty.append(ui.h('span', null, msg('panel.lan.emptyTitle')), ui.h('p', null, lan?.running ? msg('panel.lan.emptyRunning') : msg('panel.lan.emptyOff')));
            qrList.append(empty);
        }
        pairButton.textContent = pairingCards.length ? msg('panel.lan.hideQr') : msg('panel.lan.showQr');
        lanNote.textContent = actionNote;
    }
    function renderLan() {
        pairButton.disabled = !lan?.running || !lan.urls.length || lanBusy;
        resetButton.disabled = !lan?.running || lanBusy;
        if (!lanDirty) {
            enabled.checked = lan?.enabled ?? false;
            port.value = String(lan?.port ?? 7798);
            address.value = lan?.publicUrl ?? '';
        }
        lanBadge.textContent = lan?.error ? msg('panel.lan.badgeUnavailable') : lan?.running ? msg('panel.lan.badgeOn') : msg('panel.lan.badgeOff');
        lanNote.textContent = lan?.error || actionNote || (lan?.enabled && !lan.running ? msg('panel.lan.waitRestart') : '');
        const urls = lan?.urls ?? [];
        const key = JSON.stringify(urls);
        if (key !== addressKey) {
            const previous = pick.value;
            addressKey = key;
            pairingCards = [];
            pick.replaceChildren();
            for (const href of urls) {
                const option = ui.h('option', null, href);
                option.value = href;
                pick.append(option);
            }
            if (!urls.length) {
                const option = ui.h('option', null, msg('panel.lan.noAddress'));
                option.value = '';
                pick.append(option);
            }
            pick.value = urls.includes(previous) ? previous : urls.find(href => href === lan?.publicUrl || /^http:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(href)) ?? urls[0] ?? '';
            drawPairing();
        }
        pick.disabled = !lan?.running || !urls.length || lanBusy;
        if (!lan?.running && pairingCards.length) {
            pairingCards = [];
            drawPairing();
        }
        lanNote.textContent = lan?.error || actionNote || (lan?.enabled && !lan.running ? msg('panel.lan.waitRestart') : '');
    }
    async function saveAccess() {
        if (lanBusy || ctx.signal.aborted)
            return;
        const value = Number(port.value), publicUrl = address.value.trim(), allow = enabled.checked;
        if (!Number.isInteger(value) || value < 1 || value > 65535 || value === 7797 || (publicUrl && !mailboxUrl(publicUrl))) {
            actionNote = msg('panel.lan.invalidSettings');
            lanNote.textContent = actionNote;
            return;
        }
        lanBusy = true;
        saveLan.disabled = true;
        renderLan();
        try {
            await ctx.setConfig('world:bottle', { 'worlds.bottle.lanEnabled': allow, 'worlds.bottle.lanPort': value, 'worlds.bottle.lanPublicUrl': publicUrl });
            if (!ctx.signal.aborted) {
                lanDirty = false;
                pairingCards = [];
                actionNote = msg('panel.lan.saved');
                drawPairing();
            }
        }
        catch {
            if (!ctx.signal.aborted) {
                actionNote = msg('panel.lan.saveFailed');
                lanNote.textContent = actionNote;
            }
        }
        finally {
            lanBusy = false;
            if (!ctx.signal.aborted) {
                saveLan.disabled = false;
                renderLan();
            }
        }
    }
    async function showPairing(reset) {
        if (lanBusy || !lan?.running || ctx.signal.aborted)
            return;
        lanBusy = true;
        pairingCards = [];
        actionNote = msg('panel.lan.preparing');
        drawPairing();
        renderLan();
        try {
            const result = await ctx.invoke(reset ? 'resetPairing' : 'pairing');
            if (ctx.signal.aborted)
                return;
            pairingCards = result.cards.filter(item => item.qr.startsWith('data:image/png;base64,') && lan?.urls.some(href => new URL(href).origin === new URL(item.url).origin));
            actionNote = pairingCards.length ? (reset ? msg('panel.lan.revoked') : '') : msg('panel.lan.noPairAddress');
            drawPairing();
        }
        catch {
            if (!ctx.signal.aborted) {
                actionNote = msg('panel.lan.pairFailed');
                drawPairing();
            }
        }
        finally {
            lanBusy = false;
            resetArmed = false;
            if (!ctx.signal.aborted) {
                resetButton.textContent = msg('panel.lan.reset');
                renderLan();
            }
        }
    }
    const refreshDataLocale = mountDataManager(ctx, msg);
    function applyStaticLocale() {
        cardTitle.textContent = msg('panel.title');
        cardDesc.textContent = msg('panel.description');
        button.textContent = msg('panel.open');
        feedback.title = msg('panel.feedbackTitle');
        wakeHeading.textContent = msg('panel.wake.heading');
        wakeHelp.textContent = msg('panel.wake.help');
        lanHeading.textContent = msg('panel.lan.heading');
        lanSub.textContent = msg('panel.lan.subtitle');
        accessHeading.textContent = msg('panel.lan.accessHeading');
        allowSpan.textContent = msg('panel.lan.allowOther');
        saveLan.textContent = msg('panel.lan.save');
        addressHelp.textContent = msg('panel.lan.addressHelp');
        restartHelp.textContent = msg('panel.lan.restartHelp');
        pairHeading.textContent = msg('panel.lan.pairHeading');
        lanWarning.textContent = msg('panel.lan.warning');
        lanFirewall.textContent = msg('panel.lan.firewallHelp');
        if (!resetArmed)
            resetButton.textContent = msg('panel.lan.reset');
        drawPairing();
        refreshDataLocale();
    }
    let pending = false;
    let refreshSeq = 0;
    const refresh = async (force = false) => {
        if ((!force && pending) || ctx.signal.aborted)
            return;
        pending = true;
        const seq = ++refreshSeq;
        try {
            const status = await ctx.invoke('status');
            if (ctx.signal.aborted || seq !== refreshSeq)
                return;
            const overlaySig = status.localeOverlay ? JSON.stringify(status.localeOverlay) : '';
            if (overlaySig !== lastOverlaySig) {
                lastOverlaySig = overlaySig;
                dict = mergeClientLocale(baseLocale, status.localeOverlay);
                applyStaticLocale();
            }
            feedbackUrl = null;
            try {
                const target = new URL(status.feedbackUrl ?? '');
                if (target.protocol === 'https:' && target.hostname === 'docs.qq.com' && !target.username && !target.password)
                    feedbackUrl = target.href;
            }
            catch { /* Older hosts may not yet expose the form. */ }
            feedback.disabled = !feedbackUrl;
            feedback.textContent = msg('panel.feedbackPrefix') + (status.version ? 'V' + status.version : msg('panel.feedbackVersionUnavailable'));
            wake = status.wake ?? null;
            lan = status.lan;
            if (!lanBusy)
                renderLan();
            renderWake();
            let headerFailed = false;
            if (typeof ctx.refresh === 'function') {
                try {
                    await ctx.refresh();
                }
                catch {
                    headerFailed = true;
                }
            }
            if (ctx.signal.aborted || seq !== refreshSeq)
                return;
            url = reachableMailbox(status.links ?? (status.url ? [{ href: status.url }] : []), ctx.root.ownerDocument.defaultView?.location?.hostname);
            button.disabled = opening || !url;
            note.textContent = url ? msg('panel.ready') + (headerFailed ? msg('panel.headerSyncFailed') : '') : msg('panel.unavailable');
        }
        catch {
            if (!ctx.signal.aborted && seq === refreshSeq) {
                wake = null;
                lan = undefined;
                renderLan();
                controls.forEach(item => { item.toggle.disabled = true; item.save.disabled = true; });
                url = null;
                button.disabled = true;
                note.textContent = msg('panel.error');
            }
        }
        finally {
            if (seq === refreshSeq)
                pending = false;
        }
    };
    await refresh();
    if (!ctx.signal.aborted)
        ctx.interval(() => { void refresh(); }, 5000);
}
const DATA_CATEGORY_KEYS = ['letters', 'notes', 'system', 'drafts', 'stars', 'doodles', 'fonts', 'sounds', 'theme', 'preferences'];
/** Dedicated human data card. Never send file contents through config, memo or logs. */
export function mountDataManager(ctx, msgOverride) {
    const zh = ctx.language === 'zh' || ctx.language === 'zh-Hant', ui = ctx.ui;
    const fallbackBase = zh ? PANEL_ZH : PANEL_EN;
    const msg = msgOverride ?? ((key, vars) => formatMessage(fallbackBase[key] ?? key, vars));
    const card = ui.h('section', 'bottle-data-card');
    card.id = 'bottle-data-manager';
    const heading = ui.h('h3', null, msg('panel.data.heading'));
    const status = ui.h('p', 'bottle-data-note', msg('panel.data.checking'));
    status.setAttribute('role', 'status');
    const check = ui.button(msg('panel.data.check'), { onClick: () => { void refreshData(); } });
    const types = ui.h('fieldset', 'bottle-data-types');
    const legend = ui.h('legend', null, msg('panel.data.legend'));
    types.append(legend);
    const categorySpans = [];
    const checks = DATA_CATEGORY_KEYS.map(id => {
        const row = ui.h('label'), input = ui.h('input');
        input.type = 'checkbox';
        input.checked = true;
        input.value = id;
        const span = ui.h('span', null, msg(`panel.data.cat.${id}`));
        categorySpans.push({ id, span });
        row.append(input, span);
        types.append(row);
        return input;
    });
    const actions = ui.h('div', 'bottle-data-actions');
    const exportButton = ui.button(msg('panel.data.export'), { variant: 'primary', onClick: () => {
            void run(async () => {
                const selected = checks.filter(i => i.checked).map(i => i.value);
                await download(await invoke('export', selected));
                notice.textContent = msg('panel.data.downloaded');
            });
        } });
    const picker = ui.h('input');
    picker.type = 'file';
    picker.hidden = true;
    picker.accept = '.bottle-backup,.json,application/json,application/gzip';
    const importButton = ui.button(msg('panel.data.chooseBackup'), { onClick: () => picker.click() });
    const notice = ui.h('p', 'bottle-data-note');
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
    const comparison = ui.h('section', 'bottle-data-comparison');
    comparison.hidden = true;
    comparison.setAttribute('aria-label', msg('panel.data.compareAria'));
    const saved = ui.h('details', 'bottle-data-saved');
    const savedSummary = ui.h('summary', null, msg('panel.data.savedSummary'));
    saved.append(savedSummary);
    const savedList = ui.h('div', 'bottle-data-backups');
    saved.append(savedList);
    const soundArea = ui.h('div', 'bottle-data-sounds');
    const dataHelp = ui.h('p', 'bottle-data-help', msg('panel.data.help'));
    actions.append(exportButton, importButton);
    card.append(heading, status, check, types, actions, picker, notice, comparison, dataHelp, saved, soundArea);
    ctx.root.append(card);
    let busy = false, previewId = null, transferId = null;
    const invoke = (method, input) => ctx.invoke('data:' + method, input === undefined ? [] : [input]);
    function disable(value) {
        busy = value;
        card.querySelectorAll('button').forEach(b => { b.disabled = value; });
        checks.forEach(c => { c.disabled = value; });
        card.setAttribute('aria-busy', String(value));
    }
    async function run(action) {
        if (busy || ctx.signal.aborted)
            return;
        disable(true);
        notice.textContent = msg('panel.data.working');
        try {
            await action();
        }
        catch (e) {
            if (!ctx.signal.aborted)
                notice.textContent = e instanceof Error ? e.message : msg('panel.data.failed');
        }
        finally {
            if (!ctx.signal.aborted)
                disable(false);
        }
    }
    function bytesToBase64(bytes) {
        let binary = '';
        for (let i = 0; i < bytes.length; i += 8192)
            binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        return btoa(binary);
    }
    async function download(item) {
        transferId = item.id;
        const pieces = [];
        let offset = 0;
        try {
            while (offset < item.size) {
                if (ctx.signal.aborted)
                    throw Error('Cancelled');
                const result = await invoke('download', { id: item.id, offset });
                const data = Uint8Array.from(atob(result.data), c => c.charCodeAt(0));
                if (!data.length)
                    throw Error('Download interrupted');
                pieces.push(data);
                offset += data.length;
                notice.textContent = msg('panel.data.downloading', { pct: Math.round(offset / item.size * 100) });
            }
            const blob = new Blob(pieces, { type: 'application/gzip' }), href = URL.createObjectURL(blob), link = ui.h('a');
            link.href = href;
            link.download = item.name;
            link.hidden = true;
            card.append(link);
            link.click();
            link.remove();
            const resource = ctx.own({ dispose: () => URL.revokeObjectURL(href) });
            ctx.timeout(() => resource.dispose(), 1000);
        }
        finally {
            await invoke('cancel', { id: item.id }).catch(() => { });
            transferId = null;
        }
    }
    async function refreshData() {
        try {
            const data = await invoke('status');
            if (ctx.signal.aborted)
                return;
            const migration = data.migration?.files ? msg('panel.data.migrated', { files: data.migration.files }) : '';
            const retained = data.retainedSources?.length ? msg('panel.data.retainedSources') : '';
            status.textContent = msg('panel.data.statusSqlite', { total: data.counts?.total ?? 0, migration, retained });
            savedList.replaceChildren();
            for (const backup of data.backups ?? []) {
                const row = ui.h('div', 'bottle-data-backup-row');
                const text = ui.h('span', null, (backup.id.startsWith('migration-') ? msg('panel.data.backupMigration') : msg('panel.data.backupReplace')) + ' ' + new Date(backup.at).toLocaleString());
                const get = ui.button(msg('panel.data.download'), { onClick: () => { void run(async () => { await download(await invoke('backup', { id: backup.id })); }); } });
                let armed = false;
                const remove = ui.button(msg('panel.data.delete'), { onClick: () => {
                        if (!armed) {
                            armed = true;
                            remove.textContent = msg('panel.data.deleteConfirm');
                            return;
                        }
                        void run(async () => { await invoke('removeBackup', { id: backup.id }); await refreshData(); notice.textContent = msg('panel.data.deleted'); });
                    } });
                row.append(text, get, remove);
                savedList.append(row);
            }
            if (!data.backups?.length)
                savedList.append(ui.h('p', null, msg('panel.data.noBackups')));
            soundArea.replaceChildren();
            if (data.sounds?.length) {
                const label = ui.h('label', null, msg('panel.data.savedSounds')), select = ui.h('select');
                for (const sound of data.sounds) {
                    const option = ui.h('option', null, sound.name);
                    option.value = sound.id;
                    select.append(option);
                }
                label.append(select);
                soundArea.append(label);
                for (const kind of ['incoming', 'reply']) {
                    soundArea.append(ui.button(msg(kind === 'incoming' ? 'panel.data.useIncoming' : 'panel.data.useReply'), { onClick: () => {
                            void run(async () => { await ctx.invoke('data:applySound', [{ kind, id: select.value }]); notice.textContent = msg('panel.data.soundApplied'); });
                        } }));
                }
            }
        }
        catch (e) {
            if (!ctx.signal.aborted)
                status.textContent = e instanceof Error ? e.message : msg('panel.data.statusError');
        }
    }
    picker.onchange = () => {
        const file = picker.files?.[0];
        picker.value = '';
        if (!file)
            return;
        void run(async () => {
            if (file.size > 128 * 1024 * 1024)
                throw Error(msg('panel.data.tooLarge'));
            if (previewId) {
                await invoke('cancel', { id: previewId });
                previewId = null;
            }
            comparison.hidden = true;
            const upload = await invoke('begin', { size: file.size });
            transferId = upload.id;
            try {
                for (let offset = 0; offset < file.size; offset += upload.chunkBytes) {
                    const bytes = new Uint8Array(await file.slice(offset, offset + upload.chunkBytes).arrayBuffer());
                    await invoke('chunk', { id: upload.id, offset, data: bytesToBase64(bytes) });
                    notice.textContent = msg('panel.data.reading', { pct: Math.round((offset + bytes.length) / file.size * 100) });
                }
                const result = await invoke('preview', { id: upload.id });
                transferId = null;
                if (ctx.signal.aborted)
                    return;
                previewId = result.id;
                showComparison(result);
                notice.textContent = msg('panel.data.checked');
            }
            catch (e) {
                await invoke('cancel', { id: upload.id }).catch(() => { });
                transferId = null;
                throw e;
            }
        });
    };
    function showComparison(data) {
        comparison.replaceChildren();
        comparison.hidden = false;
        comparison.append(ui.h('h4', null, msg('panel.data.compareHeading')));
        const table = ui.h('table'), thead = ui.h('thead'), head = ui.h('tr');
        for (const text of [msg('panel.data.colCount'), msg('panel.data.colCurrent'), msg('panel.data.colIncoming')])
            head.append(ui.h('th', null, text));
        thead.append(head);
        table.append(thead);
        const body = ui.h('tbody');
        for (const [key, labelKey] of [['sent', 'panel.data.rowSent'], ['received', 'panel.data.rowReceived'], ['reply', 'panel.data.rowReply'], ['system', 'panel.data.rowSystem'], ['total', 'panel.data.rowTotal']]) {
            const row = ui.h('tr');
            row.append(ui.h('th', null, msg(labelKey)), ui.h('td', null, String(data.current[key])), ui.h('td', null, String(data.incoming[key])));
            body.append(row);
        }
        table.append(body);
        comparison.append(table);
        comparison.append(ui.h('p', null, msg('panel.data.included', { list: (data.categories ?? []).map(c => msg(`panel.data.cat.${c.id}`) || c.label).join(msg('panel.data.listSep')) })), ui.h('p', 'bottle-data-help', msg('panel.data.replaceHelp')));
        const backupLabel = ui.h('label', 'bottle-data-backup-choice'), backup = ui.h('input');
        backup.type = 'checkbox';
        backup.checked = true;
        backupLabel.append(backup, ui.h('span', null, msg('panel.data.backupBeforeReplace')));
        comparison.append(backupLabel);
        const buttons = ui.h('div', 'bottle-data-actions');
        buttons.append(ui.button(msg('panel.data.cancelImport'), { onClick: () => { void run(async () => { await invoke('cancel', { id: previewId }); previewId = null; comparison.hidden = true; notice.textContent = msg('panel.data.cancelled'); }); } }));
        for (const mode of ['merge', 'replace']) {
            buttons.append(ui.button(msg(mode === 'merge' ? 'panel.data.merge' : 'panel.data.replace'), {
                variant: mode === 'merge' ? 'primary' : undefined,
                onClick: () => { void run(async () => { const result = await invoke('confirm', { id: previewId, mode, backup: backup.checked }); notice.textContent = result.message; previewId = null; comparison.hidden = true; await refreshData(); }); },
            }));
        }
        comparison.append(buttons);
        comparison.tabIndex = -1;
        comparison.focus({ preventScroll: true });
    }
    ctx.own({ dispose: () => { if (transferId)
            ctx.notifyOnUnmount?.('data:cancel', [{ id: transferId }]); if (previewId)
            ctx.notifyOnUnmount?.('data:cancel', [{ id: previewId }]); } });
    ctx.timeout(() => { void refreshData(); }, 0);
    return () => {
        heading.textContent = msg('panel.data.heading');
        check.textContent = msg('panel.data.check');
        legend.textContent = msg('panel.data.legend');
        for (const item of categorySpans)
            item.span.textContent = msg(`panel.data.cat.${item.id}`);
        exportButton.textContent = msg('panel.data.export');
        importButton.textContent = msg('panel.data.chooseBackup');
        comparison.setAttribute('aria-label', msg('panel.data.compareAria'));
        savedSummary.textContent = msg('panel.data.savedSummary');
        dataHelp.textContent = msg('panel.data.help');
    };
}
const bundle = { panels: { mailbox: { mount: mountMailbox } } };
export default bundle;
