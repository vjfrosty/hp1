/**
 * Seeds a local throwaway database with the legacy demo data (git
 * f786e8c:apps/legacy-vite/src/data/seedData.ts) for e2e tests and local dev.
 *
 *   DATABASE_URL=postgres://postgres:postgres@db.localtest.me:5432/main npx tsx scripts/seed.ts
 *
 * Refuses any DATABASE_URL whose host is not local. Every row has a
 * deterministic id or key and is inserted with ON CONFLICT DO NOTHING, so a
 * second run adds nothing and keeps the invite codes of the first.
 */
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

import { districtPoint, type HumorousRoleId, type SeasonalThemeId, type VenueType } from "@hp1/shared";
import { neon, neonConfig } from "@neondatabase/serverless";
import { inArray } from "drizzle-orm";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";

import { applyLocalNeonProxy, isLocalDatabaseUrl } from "../lib/db/local-proxy.mjs";
import * as s from "../lib/db/schema";
import { newInviteCode } from "../lib/events/invite";

type Db = NeonHttpDatabase<typeof s>;

/** A stable UUID (v4 layout) for a seed key, so reruns hit the same rows. */
export function seedId(key: string): string {
  const h = createHash("sha256").update(`hp1-seed:${key}`).digest("hex");
  const variant = "89ab"[parseInt(h[16], 16) & 3];
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const IMAGES = {
  heroMehana: "/images/hero_mehana_table_1795110175071.jpg",
  bbqYard: "/images/gathering_bbq_yard_1795110176773.jpg",
  villaFire: "/images/gathering_villa_fire_1795110106084.jpg",
  homeTable: "/images/gathering_home_table_1795110089598.jpg",
};

// ─── people ──────────────────────────────────────────────────────────────────

type UserKey =
  | "me" | "petar" | "damyan" | "ivelin" | "nikolay" | "kolyo" | "stoyan" | "georgi" | "boyan"
  | "mitko" | "atanas" | "hristo" | "valyo" | "krasimir" | "martin" | "stefan" | "radoslav" | "dimitar" | "todor";

const USERS: Record<UserKey, { nickname: string; initials: string; color: string; city: string; neighborhood?: string; roleId?: HumorousRoleId }> = {
  me: { nickname: "Ясен (Бай Ясо)", initials: "ЯИ", color: "#1C4532", city: "София", neighborhood: "Лозенец", roleId: "meze_guardian" },
  petar: { nickname: "Петър", initials: "ПД", color: "#7C232B", city: "София", neighborhood: "Лозенец", roleId: "political_analyst" },
  damyan: { nickname: "Дамян", initials: "ДК", color: "#1C4532", city: "София", roleId: "chief_taster" },
  ivelin: { nickname: "Ивелин", initials: "ИМ", color: "#8A5A2B", city: "София", roleId: "philosopher" },
  nikolay: { nickname: "Николай", initials: "НС", color: "#364958", city: "София", roleId: "designated_driver" },
  kolyo: { nickname: "Кольо", initials: "КГ", color: "#5B3A29", city: "София", neighborhood: "Драгалевци", roleId: "grill_master" },
  stoyan: { nickname: "Стоян", initials: "СВ", color: "#1C4532", city: "София", roleId: "meze_guardian" },
  georgi: { nickname: "Георги", initials: "ГТ", color: "#7C232B", city: "София", roleId: "philosopher" },
  boyan: { nickname: "Боян", initials: "БП", color: "#4A5568", city: "София", roleId: "political_analyst" },
  mitko: { nickname: "Митко (Майна)", initials: "МП", color: "#7C232B", city: "Пловдив", neighborhood: "Капана", roleId: "chief_taster" },
  atanas: { nickname: "Атанас", initials: "АК", color: "#1C4532", city: "Пловдив", roleId: "philosopher" },
  hristo: { nickname: "Христо", initials: "ХН", color: "#6D4C41", city: "Пловдив", roleId: "grill_master" },
  valyo: { nickname: "Вальо", initials: "ВГ", color: "#2B5B3B", city: "София", neighborhood: "Оборище", roleId: "political_analyst" },
  krasimir: { nickname: "Красимир", initials: "КМ", color: "#7C232B", city: "София", roleId: "designated_driver" },
  martin: { nickname: "Мартин", initials: "МА", color: "#364958", city: "София" },
  stefan: { nickname: "Стефан", initials: "СТ", color: "#8A5A2B", city: "София" },
  radoslav: { nickname: "Радослав", initials: "РА", color: "#5B3A29", city: "София" },
  dimitar: { nickname: "Димитър", initials: "ДИ", color: "#2B5B3B", city: "Пловдив" },
  todor: { nickname: "Тодор", initials: "ТО", color: "#4A5568", city: "Пловдив" },
};

const userId = (k: UserKey) => seedId(`user:${k}`);

// ─── groups ──────────────────────────────────────────────────────────────────

type GroupKey = "grp_1" | "grp_2" | "grp_3";

const GROUPS: Record<GroupKey, {
  name: string; motto: string; city: string; schedule: string; quorum: number; held: number;
  createdBy: UserKey; members: UserKey[];
  slots: { key: string; label: string; days: number; time: string; voters: UserKey[] }[];
}> = {
  grp_1: {
    name: "Клуб на петъчната салата", motto: "Първо режем доматите, после оправяме държавата.", city: "София",
    schedule: "Всеки петък от 19:30 ч.", quorum: 4, held: 18, createdBy: "petar",
    members: ["petar", "damyan", "ivelin", "nikolay", "me", "martin", "stefan"],
    slots: [
      { key: "qs1", label: "Петък вечер", days: 7, time: "19:30", voters: ["petar", "damyan", "nikolay", "me"] },
      { key: "qs2", label: "Събота обедна скара", days: 8, time: "14:00", voters: ["ivelin", "damyan"] },
      { key: "qs3", label: "Четвъртък след работа", days: 6, time: "19:00", voters: ["petar"] },
    ],
  },
  grp_2: {
    name: "Комисия по скарата — Витоша", motto: "Температурата на жарта не подлежи на демократично гласуване.", city: "София",
    schedule: "Два пъти месечно в събота", quorum: 4, held: 11, createdBy: "kolyo",
    members: ["kolyo", "stoyan", "georgi", "boyan", "me", "radoslav"],
    slots: [
      { key: "qs4", label: "Събота под асмата", days: 8, time: "15:30", voters: ["kolyo", "stoyan", "georgi"] },
      { key: "qs5", label: "Неделя ранен следобед", days: 9, time: "13:30", voters: ["kolyo", "me"] },
    ],
  },
  grp_3: {
    name: "Съвет на старейшините — Капана", motto: "Айляк, добра туршия и точни хора.", city: "Пловдив",
    schedule: "Неделя вечер край камината", quorum: 3, held: 9, createdBy: "mitko",
    members: ["mitko", "atanas", "hristo", "dimitar", "todor"],
    slots: [{ key: "qs6", label: "Неделя вечер", days: 9, time: "18:00", voters: ["mitko", "atanas", "hristo"] }],
  },
};

// ─── events ──────────────────────────────────────────────────────────────────

type EventKey = "evt_1" | "evt_2" | "evt_3" | "evt_4" | "evt_past_1" | "evt_past_2";

interface SeedEvent {
  title: string; description: string; days: number; time: string;
  city: string; neighborhood: string; venueName: string; exactAddress: string; venueType: VenueType;
  maxAttendees: number; isPrivate: boolean; manualApproval: boolean; friendsOnly: boolean;
  plannedFood: string; seasonalTheme: SeasonalThemeId; cover: string;
  organizer: UserKey; group?: GroupKey;
  attendees: { user: UserKey; status: "confirmed" | "maybe" | "declined" | "pending_approval"; nonAlcoholic?: boolean; lateMinutes?: number; excuse?: string }[];
  messages: { key: string; sender?: UserKey; text: string; pinned?: boolean; locationCard?: boolean; reactions?: Record<string, UserKey[]> }[];
  polls: { key: string; question: string; by: UserKey; options: { key: string; label: string; votes: UserKey[] }[] }[];
  contributions: { key: string; item: string; category: string; status: "free" | "claimed" | "done"; to?: UserKey }[];
}

const EVENTS: Record<EventKey, SeedEvent> = {
  evt_1: {
    title: "Петъчна комисия по важните въпроси",
    description: "Трябва окончателно да решим кой е виновен за трафика по „Черни връх“ и дали домашната туршия от миналата зима още държи ниво. Има безалкохолна бира и лимонада за шофьорите.",
    days: 1, time: "19:30", city: "София", neighborhood: "Лозенец", venueName: "Механа „Старият орех“",
    exactAddress: "ул. „Милин камък“ 14, маса №6 до камината (резервация на името на Петър)", venueType: "механа",
    maxAttendees: 6, isPrivate: false, manualApproval: false, friendsOnly: false,
    plannedFood: "Шопска салата, печени чушки с чесън, домашна луканка и ребра на скара", seasonalTheme: "classic",
    cover: IMAGES.heroMehana, organizer: "petar", group: "grp_1",
    attendees: [
      { user: "petar", status: "confirmed" },
      { user: "damyan", status: "confirmed" },
      { user: "ivelin", status: "confirmed", lateMinutes: 15 },
      { user: "nikolay", status: "confirmed", nonAlcoholic: true },
      { user: "me", status: "confirmed" },
    ],
    messages: [
      { key: "m1", text: "Петър свика заседанието. Масата е запазена за 19:30 ч." },
      { key: "m2", text: "Дамян потвърди. Събранието става сериозно.", reactions: { "👏": ["petar"] } },
      { key: "m3", sender: "petar", text: "Момчета, резервацията е за 6 души в дъното до прозореца. Не забравяйте да гласувате в „Съдът на мезето“!", pinned: true, locationCard: true, reactions: { "👍": ["damyan", "me"] } },
      { key: "m4", text: "Ивелин пак е на 15 минути.", reactions: { "😂": ["petar", "nikolay"] } },
      { key: "m5", sender: "nikolay", text: "Аз съм с колата днес, така че съм на безалкохолно и после разкарвам по Лозенец и Иван Вазов.", reactions: { "🙌": ["petar", "damyan", "me"] } },
    ],
    polls: [
      { key: "poll_1", question: "Шопска или овчарска салата да е основна точка?", by: "petar", options: [
        { key: "o1", label: "Класическа шопска с много сирене", votes: ["petar", "damyan", "nikolay", "me"] },
        { key: "o2", label: "Овчарска с яйце и гъби", votes: ["ivelin"] },
        { key: "o3", label: "Въздържал се (ям всичко)", votes: [] },
      ] },
      { key: "poll_2", question: "Люто или без люто към скарата?", by: "damyan", options: [
        { key: "o4", label: "Пукани люти чушлета задължително", votes: ["petar", "damyan", "me"] },
        { key: "o5", label: "Без люто, пазим стомаха", votes: ["nikolay"] },
      ] },
    ],
    contributions: [
      { key: "c1", item: "Шопска салата (поръчка веднага)", category: "салата", status: "free" },
      { key: "c2", item: "Домашна луканка от Троян", category: "мезе", status: "claimed", to: "damyan" },
      { key: "c3", item: "Вода и безалкохолни за шофьора", category: "напитки", status: "done", to: "nikolay" },
      { key: "c4", item: "Плейлист със стари градски и рок", category: "логистика", status: "claimed", to: "ivelin" },
    ],
  },
  evt_2: {
    title: "Шопската салата няма да се изяде сама",
    description: "Съботен двор под асмата в Драгалевци. Палим дървени въглища в 16:00, мятаме кебапчета и печени чушки. Децата и колите имат къде да спрат, безалкохолното е охладено.",
    days: 2, time: "16:30", city: "София", neighborhood: "Драгалевци", venueName: "Дворът на бай Кольо",
    exactAddress: "ул. „Папрат“ 22Б, зелена порта с орех отпред (звънете на Кольо)", venueType: "двор",
    maxAttendees: 8, isPrivate: true, manualApproval: true, friendsOnly: true,
    plannedFood: "Скара на дървени въглища, шопска, печени чушки, кьопоолу и топла питка", seasonalTheme: "summer_garden",
    cover: IMAGES.bbqYard, organizer: "kolyo", group: "grp_2",
    attendees: [
      { user: "kolyo", status: "confirmed" },
      { user: "stoyan", status: "confirmed" },
      { user: "georgi", status: "maybe" },
      { user: "boyan", status: "declined", excuse: "Жената има други планове." },
    ],
    messages: [
      { key: "m20", sender: "kolyo", text: "Въглищата са сухи, щипките са наточени. Който идва, да се пише за салатата или хляба!", pinned: true, reactions: { "🔥": ["stoyan"] } },
    ],
    polls: [
      { key: "poll_3", question: "Скара или домашни мезета да доминират?", by: "kolyo", options: [
        { key: "o6", label: "Класическа скара — кебапчета и кюфтета", votes: ["kolyo", "stoyan"] },
        { key: "o7", label: "Повече домашни разядки и сирена", votes: [] },
      ] },
    ],
    contributions: [
      { key: "c21", item: "Скара и дървени въглища", category: "скара", status: "done", to: "kolyo" },
      { key: "c22", item: "Шопска салата (краставици и домати)", category: "салата", status: "claimed", to: "stoyan" },
      { key: "c23", item: "Овче сирене (500 г)", category: "мезе", status: "free" },
      { key: "c24", item: "Вода, газирана и безалкохолни", category: "напитки", status: "free" },
      { key: "c25", item: "Чинии, чаши, салфетки", category: "логистика", status: "free" },
    ],
  },
  evt_3: {
    title: "Извънредно заседание край камината",
    description: "Отваряме първия буркан царска туршия за сезона. Спокойна мъжка компания, разговори за коли, риболов и планина. Който е с кола — има домашен айрян и билков чай.",
    days: 3, time: "18:00", city: "Пловдив", neighborhood: "Капана", venueName: "Кръчма „При майстора“",
    exactAddress: "ул. „Христо Дюкмеджиев“ 9, вътрешната зала с камината", venueType: "вила",
    maxAttendees: 6, isPrivate: false, manualApproval: false, friendsOnly: false,
    plannedFood: "Царска туршия, кашкавал на плоча, телешки суджук и печен картоф", seasonalTheme: "winter_turshiya",
    cover: IMAGES.villaFire, organizer: "mitko",
    attendees: [
      { user: "mitko", status: "confirmed" },
      { user: "atanas", status: "confirmed" },
      { user: "hristo", status: "confirmed" },
    ],
    messages: [{ key: "m30", text: "Митко откри зимния сезон на туршията. Дневният ред е свободен." }],
    polls: [
      { key: "poll_4", question: "Туршия или прясна салата за старт?", by: "mitko", options: [
        { key: "o8", label: "Царска туршия с чесън", votes: ["mitko", "atanas"] },
        { key: "o9", label: "Зелена салата + домати", votes: ["hristo"] },
      ] },
    ],
    contributions: [
      { key: "c31", item: "Домашна царска туршия", category: "мезе", status: "done", to: "mitko" },
      { key: "c32", item: "Топъл хляб от фурната", category: "мезе", status: "free" },
      { key: "c33", item: "Вода и безалкохолни напитки", category: "напитки", status: "free" },
    ],
  },
  evt_4: {
    title: "Домашна маса и Шампионска лига",
    description: "Гледаме мача на спокойствие в Оборище без да се надвикваме с музика. Режем луканка, правим салата и обсъждаме кой треньор трябва да си ходи. Отворено за нови съседи от квартала.",
    days: 1, time: "21:00", city: "София", neighborhood: "Оборище", venueName: "Домашна маса при Вальо",
    exactAddress: "ул. „Черковна“ 48, вх. Б, ап. 11 (звънец Георгиеви)", venueType: "домашна маса",
    maxAttendees: 5, isPrivate: false, manualApproval: true, friendsOnly: false,
    plannedFood: "Нарязана луканка, зряло сирене, домати и краставици, хрупкав хляб", seasonalTheme: "classic",
    cover: IMAGES.homeTable, organizer: "valyo",
    attendees: [
      { user: "valyo", status: "confirmed" },
      { user: "krasimir", status: "confirmed", nonAlcoholic: true },
    ],
    messages: [
      { key: "m40", sender: "valyo", text: "Здравейте! Тъй като сме у дома, точният адрес се вижда след одобрение. Добре дошли са и съседи от Оборище и Редута!", pinned: true },
    ],
    polls: [
      { key: "poll_5", question: "Кой ще нареже салатата преди първия съдийски сигнал?", by: "valyo", options: [
        { key: "o10", label: "Вальо (домакински дълг)", votes: ["krasimir"] },
        { key: "o11", label: "Който дойде последен", votes: ["valyo"] },
      ] },
    ],
    contributions: [
      { key: "c41", item: "Шопска салата", category: "салата", status: "free" },
      { key: "c42", item: "Сирене и кашкавал", category: "мезе", status: "claimed", to: "valyo" },
      { key: "c43", item: "Безалкохолни и минерална вода", category: "напитки", status: "claimed", to: "krasimir" },
    ],
  },
  // The two past meetings behind the legacy chronicle entries.
  evt_past_1: {
    title: "Ноемврийско заседание на Съвета",
    description: "Редовното петъчно заседание. Дневен ред: паркирането в София и качеството на сиренето.",
    days: -7, time: "19:30", city: "София", neighborhood: "Лозенец", venueName: "Механа „Старият орех“",
    exactAddress: "ул. „Милин камък“ 14, маса №6 до камината", venueType: "механа",
    maxAttendees: 6, isPrivate: false, manualApproval: false, friendsOnly: false,
    plannedFood: "Шопска салата, овче сирене, луканка", seasonalTheme: "classic",
    cover: IMAGES.heroMehana, organizer: "petar", group: "grp_1",
    attendees: [
      { user: "petar", status: "confirmed" },
      { user: "damyan", status: "confirmed" },
      { user: "nikolay", status: "confirmed", nonAlcoholic: true },
      { user: "me", status: "confirmed" },
    ],
    messages: [{ key: "m50", sender: "nikolay", text: "Аз карам, всички се прибират с мен." }],
    polls: [],
    contributions: [{ key: "c51", item: "Овче сирене", category: "мезе", status: "done", to: "damyan" }],
  },
  evt_past_2: {
    title: "Есенна проверка на скарата",
    description: "Проверяваме скарата преди зимата. Само за комисията.",
    days: -14, time: "16:00", city: "София", neighborhood: "Драгалевци", venueName: "Дворът на бай Кольо",
    exactAddress: "ул. „Папрат“ 22Б, зелена порта с орех отпред", venueType: "двор",
    maxAttendees: 8, isPrivate: true, manualApproval: true, friendsOnly: false,
    plannedFood: "Кебапчета, кюфтета, печени чушки", seasonalTheme: "summer_garden",
    cover: IMAGES.bbqYard, organizer: "kolyo", group: "grp_2",
    attendees: [
      { user: "kolyo", status: "confirmed" },
      { user: "stoyan", status: "confirmed" },
      { user: "me", status: "confirmed" },
    ],
    messages: [],
    polls: [],
    contributions: [{ key: "c61", item: "Скара и дървени въглища", category: "скара", status: "done", to: "kolyo" }],
  },
};

const CHRONICLES: {
  key: string; event: EventKey; group: GroupKey; author: UserKey; title: string; city: string;
  decision: string; story: string; photo: string; visibility: "friends" | "group" | "public";
  tags: { user: UserKey; consented: boolean }[]; likes: UserKey[];
}[] = [
  {
    key: "chr_1", event: "evt_past_1", group: "grp_1", author: "petar", title: "Ноемврийско заседание на Съвета", city: "София",
    decision: "Решихме окончателно проблема с паркирането в София. Остава само общината да ни се обади.",
    story: "Петър закъсня само 4 минути, което е исторически рекорд. Николай ни прибра всички безопасно до вкъщи, а сиренето беше толкова добро, че поръчахме втора чиния.",
    photo: IMAGES.heroMehana, visibility: "friends",
    tags: [{ user: "petar", consented: true }, { user: "damyan", consented: true }, { user: "nikolay", consented: true }, { user: "me", consented: true }],
    likes: ["me", "petar", "damyan", "ivelin", "nikolay", "martin"],
  },
  {
    key: "chr_2", event: "evt_past_2", group: "grp_2", author: "kolyo", title: "Есенна проверка на скарата", city: "София",
    decision: "След двучасови преговори никой не отстъпи за футбола, но всички се обединиха около печените чушки.",
    story: "Кольо доказа, че кебапчетата наистина не трябва да се натискат с вилица. За пръв път никой не забрави салфетките.",
    photo: IMAGES.bbqYard, visibility: "group",
    // Стоян has not consented yet, so e2e can check that an unconsented tag stays hidden.
    tags: [{ user: "kolyo", consented: true }, { user: "stoyan", consented: false }, { user: "me", consented: true }],
    likes: ["kolyo", "stoyan", "georgi", "radoslav"],
  },
];

const WISDOM: { key: string; quote: string; quoted: UserKey; author: UserKey; context: string; group: GroupKey; daysAgo: number }[] = [
  { key: "w_1", quote: "Човек не остарява, когато побелее, а когато започне да пита дали столът има облегалка.", quoted: "ivelin", author: "me", context: "След 25-ата минута в „Старият орех“", group: "grp_1", daysAgo: 7 },
  { key: "w_2", quote: "Добрият майстор е като Йети — всеки познава някого, който го е виждал, но никой няма телефона му.", quoted: "kolyo", author: "stoyan", context: "По време на ремонта в Драгалевци", group: "grp_2", daysAgo: 14 },
  { key: "w_3", quote: "Ако в една компания има шофьор на безалкохолно и човек с домашно сирене, вечерта вече е успешна.", quoted: "damyan", author: "petar", context: "Петъчна комисия", group: "grp_1", daysAgo: 20 },
];

const NOTIFICATIONS: { key: string; type: "invite" | "change" | "quorum"; title: string; body: string; event: EventKey; minutesAgo: number; read: boolean }[] = [
  { key: "n_1", type: "quorum", title: "Кворумът е събран!", body: "„Петъчна комисия по важните въпроси“ има 5 потвърдени души. Остана само един свободен стол!", event: "evt_1", minutesAgo: 12, read: false },
  { key: "n_2", type: "invite", title: "Покана от Кольо", body: "Поканен си на „Шопската салата няма да се изяде сама“ в Драгалевци от 16:30 ч.", event: "evt_2", minutesAgo: 120, read: false },
  { key: "n_3", type: "change", title: "Внимание за салатата", body: "В „Петъчна комисия по важните въпроси“ краставиците още нямат отговорник.", event: "evt_1", minutesAgo: 180, read: true },
];

// ─── time ────────────────────────────────────────────────────────────────────

const TZ = "Europe/Sofia";

/** `hh:mm` Sofia time, `days` after today's Sofia date. */
function sofiaAt(now: Date, days: number, time: string): Date {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now).split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d + days, hh, mm);
  const offset = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "shortOffset" })
    .formatToParts(new Date(wall))
    .find((p) => p.type === "timeZoneName")!.value; // "GMT+2" or "GMT+3"
  return new Date(wall - Number(offset.replace("GMT", "") || 0) * 3_600_000);
}

// ─── rows ────────────────────────────────────────────────────────────────────

function point(city: string, neighborhood: string) {
  const p = districtPoint(city, neighborhood);
  if (!p) throw new Error(`[seed] unknown city ${city}`);
  return p;
}

export async function seed(db: Db, now = new Date()): Promise<Record<string, number>> {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
  const inserted: Record<string, number> = {};
  const count = (table: string, rows: unknown[]) => (inserted[table] = (inserted[table] ?? 0) + rows.length);

  count("users", await db.insert(s.users).values((Object.keys(USERS) as UserKey[]).map((k) => {
    const u = USERS[k];
    return {
      id: userId(k), clerkUserId: `seed_user_${k}`, nickname: u.nickname, avatarInitials: u.initials, avatarColor: u.color,
      city: u.city, neighborhood: u.neighborhood ?? null, roleId: u.roleId ?? null, ageConfirmedAt: ago(60 * 24 * 90),
      ...(k === "me" && {
        usualAvailability: "Петък след 19:00 и събота вечер", companySize: "4–6 души",
        preferredVenues: ["механа", "двор", "домашна маса"], favoriteMeze: ["Шопска салата", "Овче сирене", "Луканка и суджук"],
        interests: ["Футбол", "Технологии", "Автомобили", "Философия"], radarRadiusKm: 8,
        radarMessage: "Свободен съм за компания тази вечер.", earnedBadges: ["organizer_5", "meze_promise", "punctual_rsvp", "welcomer"],
      }),
    };
  })).onConflictDoNothing().returning({ id: s.users.id }));

  const groupKeys = Object.keys(GROUPS) as GroupKey[];
  count("groups", await db.insert(s.groups).values(groupKeys.map((k) => {
    const g = GROUPS[k];
    return {
      id: seedId(`group:${k}`), name: g.name, motto: g.motto, city: g.city, regularSchedule: g.schedule,
      quorumRequired: g.quorum, meetingsHeld: g.held, createdBy: userId(g.createdBy), inviteCode: newInviteCode(),
    };
  })).onConflictDoNothing().returning({ id: s.groups.id }));
  count("group_members", await db.insert(s.groupMembers).values(groupKeys.flatMap((k) =>
    GROUPS[k].members.map((u) => ({ groupId: seedId(`group:${k}`), userId: userId(u) })),
  )).onConflictDoNothing().returning({ id: s.groupMembers.userId }));
  const slots = groupKeys.flatMap((k) => GROUPS[k].slots.map((slot) => ({ group: k, ...slot })));
  count("quorum_slots", await db.insert(s.quorumSlots).values(slots.map((slot) => ({
    id: seedId(`slot:${slot.key}`), groupId: seedId(`group:${slot.group}`), label: slot.label, startsAt: sofiaAt(now, slot.days, slot.time),
  }))).onConflictDoNothing().returning({ id: s.quorumSlots.id }));
  count("quorum_votes", await db.insert(s.quorumVotes).values(slots.flatMap((slot) =>
    slot.voters.map((u) => ({ slotId: seedId(`slot:${slot.key}`), userId: userId(u) })),
  )).onConflictDoNothing().returning({ id: s.quorumVotes.userId }));

  const eventKeys = Object.keys(EVENTS) as EventKey[];
  const eventId = (k: EventKey) => seedId(`event:${k}`);
  count("events", await db.insert(s.events).values(eventKeys.map((k) => {
    const e = EVENTS[k];
    const startsAt = sofiaAt(now, e.days, e.time);
    const { lat, lng } = point(e.city, e.neighborhood);
    return {
      id: eventId(k), organizerId: userId(e.organizer), groupId: e.group ? seedId(`group:${e.group}`) : null,
      title: e.title, description: e.description, startsAt, city: e.city, neighborhood: e.neighborhood,
      venueName: e.venueName, exactAddress: e.exactAddress, venueType: e.venueType, approxLat: lat, approxLng: lng,
      maxAttendees: e.maxAttendees, isPrivate: e.isPrivate, manualApproval: e.manualApproval, friendsOnly: e.friendsOnly,
      plannedFood: e.plannedFood, nonAlcoholicFriendly: true, seasonalTheme: e.seasonalTheme, coverImageUrl: e.cover,
      inviteCode: newInviteCode(), createdAt: new Date(Math.min(now.getTime(), startsAt.getTime()) - 2 * 24 * 3_600_000),
    };
  })).onConflictDoNothing().returning({ id: s.events.id }));

  count("event_attendees", await db.insert(s.eventAttendees).values(eventKeys.flatMap((k) =>
    EVENTS[k].attendees.map((a) => ({
      eventId: eventId(k), userId: userId(a.user), status: a.status, isOrganizer: a.user === EVENTS[k].organizer,
      nonAlcoholic: a.nonAlcoholic ?? false, lateMinutes: a.lateMinutes ?? null, excuse: a.excuse ?? null,
    })),
  )).onConflictDoNothing().returning({ id: s.eventAttendees.userId }));

  const messages = eventKeys.flatMap((k) => EVENTS[k].messages.map((msg, i, all) => ({ event: k, minutesAgo: (all.length - i) * 15, ...msg })));
  count("event_messages", await db.insert(s.eventMessages).values(messages.map((msg) => {
    const e = EVENTS[msg.event];
    return {
      id: seedId(`message:${msg.key}`), eventId: eventId(msg.event), senderId: msg.sender ? userId(msg.sender) : null,
      text: msg.text, isSystem: !msg.sender, isPinned: msg.pinned ?? false, createdAt: ago(msg.minutesAgo),
      locationCard: msg.locationCard ? { venueName: e.venueName, neighborhood: e.neighborhood, city: e.city } : null,
    };
  })).onConflictDoNothing().returning({ id: s.eventMessages.id }));
  count("message_reactions", await db.insert(s.messageReactions).values(messages.flatMap((msg) =>
    Object.entries(msg.reactions ?? {}).flatMap(([emoji, users]) => users.map((u) => ({ messageId: seedId(`message:${msg.key}`), userId: userId(u), emoji }))),
  )).onConflictDoNothing().returning({ id: s.messageReactions.userId }));

  const polls = eventKeys.flatMap((k) => EVENTS[k].polls.map((p) => ({ event: k, ...p })));
  count("polls", await db.insert(s.polls).values(polls.map((p) => ({
    id: seedId(`poll:${p.key}`), eventId: eventId(p.event), question: p.question, createdBy: userId(p.by), isOfficialCourt: true,
  }))).onConflictDoNothing().returning({ id: s.polls.id }));
  count("poll_options", await db.insert(s.pollOptions).values(polls.flatMap((p) => p.options.map((o, position) => ({
    id: seedId(`option:${o.key}`), pollId: seedId(`poll:${p.key}`), label: o.label, position,
  })))).onConflictDoNothing().returning({ id: s.pollOptions.id }));
  count("poll_votes", await db.insert(s.pollVotes).values(polls.flatMap((p) => p.options.flatMap((o) => o.votes.map((u) => ({
    pollId: seedId(`poll:${p.key}`), optionId: seedId(`option:${o.key}`), userId: userId(u),
  }))))).onConflictDoNothing().returning({ id: s.pollVotes.userId }));

  count("contributions", await db.insert(s.contributions).values(eventKeys.flatMap((k) => EVENTS[k].contributions.map((c) => ({
    id: seedId(`contribution:${c.key}`), eventId: eventId(k), item: c.item, category: c.category, status: c.status,
    assignedToUserId: c.to ? userId(c.to) : null,
  })))).onConflictDoNothing().returning({ id: s.contributions.id }));

  count("chronicles", await db.insert(s.chronicles).values(CHRONICLES.map((c) => ({
    id: seedId(`chronicle:${c.key}`), eventId: eventId(c.event), groupId: seedId(`group:${c.group}`), authorId: userId(c.author),
    title: c.title, city: c.city, officialDecision: c.decision, story: c.story, photoUrl: c.photo, visibility: c.visibility,
    consentConfirmed: true, createdAt: sofiaAt(now, EVENTS[c.event].days + 1, "10:00"),
  }))).onConflictDoNothing().returning({ id: s.chronicles.id }));
  count("chronicle_tags", await db.insert(s.chronicleTags).values(CHRONICLES.flatMap((c) => c.tags.map((t) => ({
    chronicleId: seedId(`chronicle:${c.key}`), userId: userId(t.user), consentGivenAt: t.consented ? ago(60 * 24 * 5) : null,
  })))).onConflictDoNothing().returning({ id: s.chronicleTags.userId }));
  count("chronicle_likes", await db.insert(s.chronicleLikes).values(CHRONICLES.flatMap((c) => c.likes.map((u) => ({
    chronicleId: seedId(`chronicle:${c.key}`), userId: userId(u),
  })))).onConflictDoNothing().returning({ id: s.chronicleLikes.userId }));

  count("wisdom", await db.insert(s.wisdom).values(WISDOM.map((w) => ({
    id: seedId(`wisdom:${w.key}`), authorId: userId(w.author), quote: w.quote, quotedUserId: userId(w.quoted), context: w.context,
    consentGiven: true, sharedToGroup: true, groupId: seedId(`group:${w.group}`), createdAt: ago(w.daysAgo * 24 * 60),
  }))).onConflictDoNothing().returning({ id: s.wisdom.id }));

  count("notifications", await db.insert(s.notifications).values(NOTIFICATIONS.map((n) => ({
    id: seedId(`notification:${n.key}`), userId: userId("me"), type: n.type, title: n.title, body: n.body,
    eventId: eventId(n.event), readAt: n.read ? ago(n.minutesAgo - 5) : null, createdAt: ago(n.minutesAgo),
  }))).onConflictDoNothing().returning({ id: s.notifications.id }));

  return inserted;
}

/** The seeded events' invite codes, read back so a rerun prints the codes in the database. */
export async function seededInvites(db: Db) {
  const ids = (Object.keys(EVENTS) as EventKey[]).map((k) => seedId(`event:${k}`));
  return db
    .select({ title: s.events.title, inviteCode: s.events.inviteCode, isPrivate: s.events.isPrivate, friendsOnly: s.events.friendsOnly, startsAt: s.events.startsAt })
    .from(s.events)
    .where(inArray(s.events.id, ids))
    .orderBy(s.events.startsAt);
}

/** Connects to a local DATABASE_URL only; any other host throws before a connection is made. */
export function connectLocal(url: string | undefined): Db {
  if (!url || !isLocalDatabaseUrl(url)) {
    throw new Error("[seed] refusing to run: DATABASE_URL host must be localhost, 127.0.0.1 or *.localtest.me");
  }
  applyLocalNeonProxy(neonConfig, url);
  return drizzle(neon(url), { schema: s });
}

async function main() {
  const db = connectLocal(process.env.DATABASE_URL);
  const inserted = await seed(db);
  const total = Object.values(inserted).reduce((a, b) => a + b, 0);
  console.log(`[seed] inserted ${total} new rows`, total ? inserted : "(already seeded)");
  for (const e of await seededInvites(db)) {
    const kind = e.friendsOnly ? "friends-only" : e.isPrivate ? "private" : "public";
    console.log(`[seed] /i/${e.inviteCode}  ${kind.padEnd(12)} ${e.startsAt.toISOString()}  ${e.title}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
