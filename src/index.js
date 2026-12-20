
const CF_ACCOUNT_ID = "9f81b2db36df32d2498bc22fb01c7891";
const CF_SITE_TAG = "02c7e2b7d4ba4872b6c9fe7775b9c296";

const FIRESTORE_PROJECT = "emulator-games-id-bf695";
const TELEGRAM_API = "https://api.telegram.org/bot";
const SITE_URL = "https://emuzone.my.id";
const TIME_ZONE = "Asia/Jakarta";
const WIB_OFFSET = "+07:00";

export default {
    async fetch(request, env) {
        if (request.method !== "POST") {
            return new Response("OK");
        }

        let message;

        try {
            const update = await request.json();
            message = update.message;

            if (!message?.text || !message.from) {
                return new Response("OK");
            }

            const userId = String(message.from.id);

            if (userId !== String(env.TELEGRAM_ADMIN_ID || "")) {
                if (message.text.trim().startsWith("/")) {
                    await sendTelegramMessage(
                        env.TELEGRAM_BOT_TOKEN,
                        message.chat.id,
                        "Bot ini private."
                    );
                }

                return new Response("OK");
            }

            const startedAt = Date.now();
            const parts = message.text.trim().split(/\s+/);
            const command = parts[0].split("@")[0].toLowerCase();
            const argument = (parts[1] || "").toLowerCase();

            if (command === "/start") {
                await sendTelegramMessage(
                    env.TELEGRAM_BOT_TOKEN,
                    message.chat.id,
                    getStartMessage()
                );
            } else if (command === "/help") {
                await sendTelegramMessage(
                    env.TELEGRAM_BOT_TOKEN,
                    message.chat.id,
                    getHelpMessage()
                );
            } else if (command === "/stats") {
                const stats = await getStats(env, argument);
                stats.push("");
                stats.push("<i>Response : " + (Date.now() - startedAt) + " ms</i>");

                await sendTelegramMessage(
                    env.TELEGRAM_BOT_TOKEN,
                    message.chat.id,
                    stats.join("\n")
                );
            } else if (command === "/report") {
                const report = await buildDailyReport(env);
                report.push("");
                report.push("<i>Response : " + (Date.now() - startedAt) + " ms</i>");

                await sendTelegramMessage(
                    env.TELEGRAM_BOT_TOKEN,
                    message.chat.id,
                    report.join("\n")
                );
            } else if (command === "/game") {
                const keywordRaw = parts.slice(1).join(" ").trim();
                const keyword = keywordRaw.toLowerCase();
                const results = await getGameResults(keyword, keywordRaw);

                await sendTelegramMessage(
                    env.TELEGRAM_BOT_TOKEN,
                    message.chat.id,
                    results.join("\n")
                );
            } else if (command === "/editor") {
                const keywordRaw = parts.slice(1).join(" ").trim();
                const keyword = keywordRaw.toLowerCase();
                const results = await getEditorResults(keyword, keywordRaw);

                await sendTelegramMessage(
                    env.TELEGRAM_BOT_TOKEN,
                    message.chat.id,
                    results.join("\n")
                );
            }

            return new Response("OK");
        } catch (error) {
            console.error("Bot error:", error);

            if (message?.chat?.id && env.TELEGRAM_BOT_TOKEN) {
                try {
                    await sendTelegramMessage(
                        env.TELEGRAM_BOT_TOKEN,
                        message.chat.id,
                        [
                            "<b>⚠️ EmuZone.My.Id — Stats</b>",
                            "",
                            "Gagal mengambil data. Coba lagi nanti.",
                            "Detail: " + escapeHtml(safeError(error)),
                            "",
                            "<i>" + getJakartaTime() + " WIB</i>"
                        ].join("\n")
                    );
                } catch (sendError) {
                    console.error("Telegram error:", sendError);
                }
            }

            return new Response("OK");
        }
    },

    // Laporan harian otomatis — jadwal dikonfigurasi di wrangler.toml [triggers].
    async scheduled(event, env, ctx) {
        if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_ADMIN_ID) {
            console.error("Laporan harian dilewati: TELEGRAM_BOT_TOKEN / TELEGRAM_ADMIN_ID belum diisi");
            return;
        }

        const startedAt = Date.now();

        try {
            const report = await buildDailyReport(env);
            report.push("");
            report.push("<i>Response : " + (Date.now() - startedAt) + " ms</i>");

            await sendTelegramMessage(
                env.TELEGRAM_BOT_TOKEN,
                env.TELEGRAM_ADMIN_ID,
                report.join("\n")
            );
        } catch (error) {
            console.error("Scheduled report error:", error);

            try {
                await sendTelegramMessage(
                    env.TELEGRAM_BOT_TOKEN,
                    env.TELEGRAM_ADMIN_ID,
                    [
                        "<b>⚠️ Gagal membuat laporan otomatis</b>",
                        "",
                        "Detail: " + escapeHtml(safeError(error)),
                        "",
                        "<i>" + getJakartaTime() + " WIB</i>"
                    ].join("\n")
                );
            } catch (sendError) {
                console.error("Telegram error:", sendError);
            }
        }
    }
};

function getStartMessage() {
    return [
        "<b>🎮 EmuZone Analytics</b>",
        "",
        "Halo, AsherMod!",
        "Bot ini buat pantau performa website EmuZone.My.Id secara real-time.",
        "",
        "<b>Yang bisa lo lakuin:</b>",
        "• Pantau kunjungan website",
        "• Bandingkan traffic dengan kemarin",
        "• Lihat statistik berdasarkan periode",
        "• Cek jumlah game di katalog",
        "• Cari game via /game",
        "• Buka editor game via /editor",
        "",
        "<b>Mulai cepat:</b>",
        "/stats — snapshot hari ini",
        "/game — cari game di katalog",
        "/report — laporan harian sekarang",
        "/help — daftar semua command",
        "",
        "<blockquote>Bot ini private, akses terbatas untuk owner.",
        "Laporan harian dikirim otomatis tiap hari 07:00 WIB.</blockquote>",
        "",
        "<i>" + getJakartaTime() + " WIB</i>"
    ].join("\n");
}

function getHelpMessage() {
    return [
        "<b>🎮 EmuZone Analytics — Help</b>",
        "",
        "<b>Statistik</b>",
        "/stats — snapshot hari ini",
        "/stats today — hari ini + tren kemarin",
        "/stats week — 7 hari terakhir",
        "/stats month — 30 hari terakhir",
        "/stats all — seluruh data tersedia",
        "",
        "<b>Laporan</b>",
        "/report — laporan harian (kemarin + tren)",
        "<i>juga otomatis tiap 07:00 WIB</i>",
        "",
        "<b>Katalog Game</b>",
        "/game — 10 game terbaru",
        "/game &lt;kata kunci&gt; — cari judul / konsol / genre",
        "<i>pencarian tidak sensitif huruf besar/kecil</i>",
        "",
        "/editor &lt;nama game&gt;",
        "Link langsung ke admin editor game itu",
        "<i>contoh: /editor reco love</i>",
        "",
        "<b>Info Bot</b>",
        "/start — pesan sambutan",
        "/help — daftar command",
        "",
        "<blockquote>🔒 Akses terbatas untuk owner</blockquote>",
        "<i>" + getJakartaTime() + " WIB</i>"
    ].join("\n");
}

async function getStats(env, period) {
    const validPeriods = ["", "today", "week", "month", "all"];

    if (!validPeriods.includes(period)) {
        return [
            "<b>⚠️ Periode tidak dikenal</b>",
            "",
            "Gunakan:",
            "/stats today",
            "/stats week",
            "/stats month",
            "/stats all"
        ];
    }

    const selectedPeriod = period || "today";
    const range = getPeriodRange(selectedPeriod);

    const current = await getVisits(
        env,
        range.start,
        range.end
    );

    const games = await getGameCount();

    if (selectedPeriod === "today") {
        const yesterdayRange = getPeriodRange("yesterday");
        const yesterday = await getVisits(
            env,
            yesterdayRange.start,
            yesterdayRange.end
        );

        const trend = getTrend(current.visits, yesterday.visits);

        return [
            "<b>📊 EmuZone.My.Id — Stats</b>",
            "<i>Hari ini</i>",
            "",
            "<b>Visits</b> : " + formatNumber(current.visits),
            "<b>Pageviews</b> : " + formatNumber(current.pageViews),
            "<b>Trend</b> : " + trend,
            "",
            "<b>Catalog</b>",
            "<b>Games</b> : " + formatNumber(games),
            "",
            "<i>" + getJakartaTime() + " WIB</i>"
        ];
    }

    const labels = {
        week: "7 hari terakhir",
        month: "30 hari terakhir",
        all: "seluruh data tersedia"
    };

    return [
        "<b>📊 EmuZone.My.Id — Stats</b>",
        "<i>" + labels[selectedPeriod] + "</i>",
        "",
        "<b>Visits</b> : " + formatNumber(current.visits),
        "<b>Pageviews</b> : " + formatNumber(current.pageViews),
        "",
        "<b>Catalog</b>",
        "<b>Games</b> : " + formatNumber(games),
        "",
        "<i>" + getJakartaTime() + " WIB</i>"
    ];
}

async function getVisits(env, start, end) {
    const query = `
        query GetVisits(
            $accountTag: string!,
            $filter: RUMPageloadEventsAdaptiveGroupsFilter_InputObject!
        ) {
            viewer {
                accounts(filter: { accountTag: $accountTag }) {
                    rumPageloadEventsAdaptiveGroups(
                        filter: $filter
                        limit: 10000
                    ) {
                        count
                        sum {
                            visits
                        }
                    }
                }
            }
        }
    `;

    const response = await fetch(
        "https://api.cloudflare.com/client/v4/graphql",
        {
            method: "POST",
            headers: {
                "Authorization": "Bearer " + env.CF_API_TOKEN,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                query,
                variables: {
                    accountTag: CF_ACCOUNT_ID,
                    filter: {
                        AND: [
                            { datetime_geq: start },
                            { datetime_leq: end },
                            { siteTag: CF_SITE_TAG }
                        ]
                    }
                }
            })
        }
    );

    const data = await response.json();

    if (!response.ok || data.errors?.length) {
        console.error("Cloudflare Analytics:", data.errors || data);
        throw new Error("Cloudflare Analytics gagal");
    }

    const groups =
        data.data?.viewer?.accounts?.[0]
            ?.rumPageloadEventsAdaptiveGroups || [];

    return groups.reduce(function (total, item) {
        total.visits += Number(item.sum?.visits || 0);
        total.pageViews += Number(item.count || 0);
        return total;
    }, {
        visits: 0,
        pageViews: 0
    });
}

async function getGameCount() {
    const url =
        "https://firestore.googleapis.com/v1/projects/" +
        FIRESTORE_PROJECT +
        "/databases/(default)/documents:runAggregationQuery";

    const body = {
        structuredAggregationQuery: {
            structuredQuery: {
                from: [{ collectionId: "games" }]
            },
            aggregations: [{
                alias: "gameCount",
                count: {}
            }]
        }
    };

    const response = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
    });

    if (!response.ok) {
        console.error("Firestore count failed:", await response.text());
        throw new Error("Firestore gagal");
    }

    const results = await response.json();
    const value = results?.[0]?.result?.aggregateFields
        ?.gameCount?.integerValue;

    return Number(value || 0);
}

async function buildDailyReport(env) {
    const yesterdayRange = getPeriodRange("yesterday");
    const dayBeforeRange = getPeriodRange("daybefore");

    const [yesterday, dayBefore, games] = await Promise.all([
        getVisits(env, yesterdayRange.start, yesterdayRange.end),
        getVisits(env, dayBeforeRange.start, dayBeforeRange.end),
        getGameCount()
    ]);

    const trend = getTrend(yesterday.visits, dayBefore.visits);

    return [
        "<b>📊 Laporan Harian — EmuZone.My.Id</b>",
        "<i>Kemarin · " + formatJakartaDate(yesterdayRange.start.slice(0, 10)) + "</i>",
        "",
        "<b>Visits</b> : " + formatNumber(yesterday.visits),
        "<b>Pageviews</b> : " + formatNumber(yesterday.pageViews),
        "<b>Trend</b> : " + trend,
        "",
        "<b>Catalog</b>",
        "<b>Games</b> : " + formatNumber(games),
        "",
        "<i>" + getJakartaTime() + " WIB — laporan otomatis</i>"
    ];
}

const GAME_SEARCH_LIMIT = 200;
const MAX_GAME_RESULTS = 10;

function normalizeSearch(text) {
    return String(text || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s]/g, " ")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
}

function matchesSearch(game, keyword) {
    const queryTokens = normalizeSearch(keyword);

    const gameTokens = normalizeSearch([
        game.title,
        game.console,
        game.genre
    ].join(" "));

    return queryTokens.every(queryToken =>
        gameTokens.some(gameToken =>
            gameToken.startsWith(queryToken)
        )
    );
}

async function getGameResults(keyword, keywordRaw) {
    const header = [
        "<b>🎮 Katalog Game</b>",
        ""
    ];

    const displayKeyword = escapeHtml((keywordRaw || keyword).trim());

    if (!keyword) {
        const newest = await queryGames({
            orderBy: [
                {
                    field: { fieldPath: "createdAt" },
                    direction: "DESCENDING"
                }
            ],
            limit: MAX_GAME_RESULTS
        });

        if (!newest.length) {
            return header.concat(["<i>Katalog masih kosong.</i>"]);
        }

        return header.concat(
            ["<i>" + newest.length + " game terbaru</i>", ""],
            [formatGameList(newest)],
            ["", "<blockquote>Cari game: /game &lt;kata kunci&gt;</blockquote>"]
        );
    }

    const allGames = await queryGames({ limit: GAME_SEARCH_LIMIT });

    const matches = allGames.filter(function (game) {
    return matchesSearch(game, keyword);
   });

    if (!matches.length) {
        return header.concat([
            "<i>Tidak ada game yang cocok dengan \"" + displayKeyword + "\"</i>",
            "",
            "<blockquote>Coba kata kunci lain, atau kirim /game untuk melihat game terbaru.</blockquote>"
        ]);
    }

    const shown = matches.slice(0, MAX_GAME_RESULTS);

    return header.concat(
        [
            "<i>Hasil untuk \"" + displayKeyword + "\" — " +
                formatNumber(matches.length) + " game</i>",
            ""
        ],
        [formatGameList(shown)],
        [
            "",
            matches.length > shown.length
                ? "<blockquote>… " + formatNumber(matches.length - shown.length) +
                  " lainnya. Persempit kata kunci.</blockquote>"
                : "<blockquote>/game &lt;kata kunci&gt; untuk cari game lain</blockquote>"
        ]
    );
}

async function getEditorResults(keyword, keywordRaw) {
    const header = [
        "<b>✏️ Editor Game</b>",
        ""
    ];

    const displayKeyword = escapeHtml((keywordRaw || keyword).trim());

    if (!keyword) {
        return header.concat([
            "<blockquote>Gunakan: /editor &lt;nama game&gt;",
            "Contoh: /editor reco love</blockquote>"
        ]);
    }

    const allGames = await queryGames({ limit: GAME_SEARCH_LIMIT });

    const matches = allGames.filter(function (game) {
        return matchesSearch(game, keyword);
    });

    if (!matches.length) {
        return header.concat([
            "<i>Tidak ada game yang cocok dengan \"" + displayKeyword + "\"</i>",
            "",
            "<blockquote>Coba nama game lain, contoh: /editor reco love</blockquote>"
        ]);
    }

    const shown = matches.slice(0, MAX_GAME_RESULTS);

    return header.concat(
        [
            "<i>Hasil untuk \"" + displayKeyword + "\" — " +
                formatNumber(matches.length) + " game</i>",
            ""
        ],
        [formatEditorList(shown)],
        [
            "",
            matches.length > shown.length
                ? "<blockquote>… " + formatNumber(matches.length - shown.length) +
                  " lainnya. Persempit nama game.</blockquote>"
                : "<blockquote>Klik link untuk membuka editor game.</blockquote>"
        ]
    );
}

function formatEditorList(games) {
    return games.map(function (game, index) {
        const meta = [
            game.console,
            game.genre
        ].filter(Boolean).map(escapeHtml).join(" · ");

        let entry = "<b>" + (index + 1) + ". " +
            escapeHtml(game.title || "(tanpa judul)") + "</b>";

        if (meta) {
            entry += "\n<i>" + meta + "</i>";
        }

        if (game.id) {
            entry += "\n" + SITE_URL + "/admin/editor?id=" +
                encodeURIComponent(game.id);
        } else {
            entry += "\n<i>ID dokumen tidak tersedia</i>";
        }

        return entry;
    }).join("\n\n");
}

async function queryGames(options) {
    const url =
        "https://firestore.googleapis.com/v1/projects/" +
        FIRESTORE_PROJECT +
        "/databases/(default)/documents:runQuery";

    const structuredQuery = {
        from: [{ collectionId: "games" }],
        limit: options.limit
    };

    if (options.orderBy) {
        structuredQuery.orderBy = options.orderBy;
    }

    const response = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ structuredQuery })
    });

    if (!response.ok) {
        console.error("Firestore runQuery failed:", await response.text());
        throw new Error("Firestore gagal");
    }

    const results = await response.json();

    return (Array.isArray(results) ? results : [])
        .filter(function (item) {
            return item.document;
        })
        .map(function (item) {
            return parseGameDocument(item.document);
        });
}

function parseGameDocument(document) {
    const fields = document.fields || {};

    return {
        // Document ID = segmen terakhir document.name, dipakai editor admin.
        id: (document.name || "").split("/").pop() || "",
        title: readString(fields.title),
        console: readString(fields.console),
        genre: readString(fields.genre),
        status: readString(fields.status),
        rating: readNumber(fields.rating),
        size: readString(fields.size),
        region: readString(fields.region),
        emulator: readString(fields.emulator),
        slug: readString(fields.slug)
    };
}

function formatGameList(games) {
    return games.map(function (game, index) {
        const meta = [
            game.console,
            game.genre,
            game.rating ? "⭐ " + game.rating : "",
            game.size,
            game.region
        ].filter(Boolean).map(escapeHtml).join(" · ");

        let entry = "<b>" + (index + 1) + ". " +
            escapeHtml(game.title || "(tanpa judul)") + "</b>";

        if (meta) {
            entry += "\n<i>" + meta + "</i>";
        }

        if (game.status && game.status.toLowerCase() !== "playable") {
            entry += "\n<i>Status: " + escapeHtml(game.status) + "</i>";
        }

        if (game.slug) {
            entry += "\n" + SITE_URL + "/game?slug=" +
                encodeURIComponent(game.slug);
        }

        return entry;
    }).join("\n\n");
}

function readString(field) {
    return (field && field.stringValue) || "";
}

function readNumber(field) {
    if (!field) return 0;

    const value = field.integerValue ?? field.doubleValue;

    return value === undefined ? 0 : Number(value);
}

function formatJakartaDate(dateString) {
    return new Intl.DateTimeFormat("id-ID", {
        timeZone: TIME_ZONE,
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    }).format(new Date(dateString + "T00:00:00" + WIB_OFFSET));
}

function getPeriodRange(period) {
    const now = new Date();
    const localDate = getJakartaDate(now);

    if (period === "all") {
        // Data historis yang masih tersedia dari Analytics.
        return {
            start: "2020-01-01T00:00:00" + WIB_OFFSET,
            end: now.toISOString()
        };
    }

    if (period === "yesterday") {
        const yesterday = addDays(localDate, -1);

        return {
            start: yesterday + "T00:00:00" + WIB_OFFSET,
            end: localDate + "T00:00:00" + WIB_OFFSET
        };
    }

    if (period === "daybefore") {
        const dayBefore = addDays(localDate, -2);
        const yesterday = addDays(localDate, -1);

        return {
            start: dayBefore + "T00:00:00" + WIB_OFFSET,
            end: yesterday + "T00:00:00" + WIB_OFFSET
        };
    }

    const days = period === "week" ? 6 : period === "month" ? 29 : 0;
    const startDate = addDays(localDate, -days);

    return {
        start: startDate + "T00:00:00" + WIB_OFFSET,
        end: now.toISOString()
    };
}

function getJakartaDate(date) {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(date);

    const values = {};

    for (const part of parts) {
        values[part.type] = part.value;
    }

    return values.year + "-" + values.month + "-" + values.day;
}

function addDays(dateString, amount) {
    const date = new Date(dateString + "T12:00:00Z");
    date.setUTCDate(date.getUTCDate() + amount);

    return date.toISOString().slice(0, 10);
}

function getTrend(today, yesterday) {
    if (today === 0 && yesterday === 0) {
        return "— belum ada data";
    }

    if (yesterday === 0) {
        return "🚀 Data baru tersedia";
    }

    const percent = ((today - yesterday) / yesterday) * 100;
    const rounded = Math.round(percent * 10) / 10;
    const sign = rounded > 0 ? "+" : "";

    let emoji = "⚪";

    if (rounded >= 50) emoji = "🚀";
    else if (rounded >= 10) emoji = "🟢";
    else if (rounded > 0) emoji = "🟡";
    else if (rounded <= -50) emoji = "💀";
    else if (rounded <= -10) emoji = "🔴";
    else if (rounded < 0) emoji = "🟠";

    let result = emoji + " " + sign + rounded + "%";

    if (rounded >= 150) {
        result += " (mantap!)";
    }

    return result;
}

async function sendTelegramMessage(token, chatId, text) {
    const response = await fetch(
        TELEGRAM_API + token + "/sendMessage",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                chat_id: chatId,
                text: text,
                parse_mode: "HTML"
            })
        }
    );

    if (!response.ok) {
        console.error("Telegram sendMessage failed:", await response.text());
    }
}

function formatNumber(value) {
    return Number(value).toLocaleString("id-ID");
}

function getJakartaTime() {
    return new Intl.DateTimeFormat("id-ID", {
        timeZone: TIME_ZONE,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    }).format(new Date()).replace(".", ":").replace(":", ".");
}

function escapeHtml(text) {
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function safeError(error) {
    const message = String(error?.message || "Unknown error");
    return message.slice(0, 120);
}
