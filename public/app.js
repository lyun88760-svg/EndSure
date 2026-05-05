const state = {
  month: new Date().toISOString().slice(0, 7),
  token: localStorage.getItem("end_sure_token") || "",
  user: null,
  categories: [],
  summary: null,
  expenses: [],
  wishlist: [],
  subscriptions: [],
  splits: [],
  recurringDueSoon: [],
  riskForecast: null,
  savingsGoals: [],
  priceWatchItems: [],
  impulseGuards: [],
  household: null,
  dataSharingConsents: [],
  challenges: [],
  challengeReminders: [],
  passkeyCredentials: [],
  pushConfig: null,
  plaidStatus: null,
  communityTerms: null,
  communityPosts: [],
  adminModStats: null,
  adminReports: [],
  adminRiskPosts: [],
  adminAlerts: [],
  adminActions: [],
  adminAuthEvents: [],
  adminJobRuns: [],
  adminUsers: [],
  adminPaging: {
    reports: { limit: 40, offset: 0, hasMore: false },
    posts: { limit: 40, offset: 0, hasMore: false },
    alerts: { limit: 40, offset: 0, hasMore: false },
    actions: { limit: 40, offset: 0, hasMore: false },
    authEvents: { limit: 60, offset: 0, hasMore: false },
    jobRuns: { limit: 40, offset: 0, hasMore: false },
    users: { limit: 60, offset: 0, hasMore: false },
  },
  adminFilters: {
    reportStatus: "open",
    postRisk: "high",
    postStatus: "all",
    alertStatus: "open",
    logFrom: "",
    logTo: "",
    userRole: "all",
    userSuspended: "all",
    userQ: "",
  },
  adminAiConfig: null,
  adminAiConfigTestStatus: "未测试",
  registerFormStartedAt: Date.now(),
  registerChallenge: null,
  deferredInstallPrompt: null,
  runtimeMode: "remote",
};

function createDefaultAdminPaging() {
  return {
    reports: { limit: 40, offset: 0, hasMore: false },
    posts: { limit: 40, offset: 0, hasMore: false },
    alerts: { limit: 40, offset: 0, hasMore: false },
    actions: { limit: 40, offset: 0, hasMore: false },
    authEvents: { limit: 60, offset: 0, hasMore: false },
    jobRuns: { limit: 40, offset: 0, hasMore: false },
    users: { limit: 60, offset: 0, hasMore: false },
  };
}

const els = {
  tabs: document.getElementById("tabs"),
  refreshBtn: document.getElementById("refreshBtn"),
  installPwaBtn: document.getElementById("installPwaBtn"),
  enablePushBtn: document.getElementById("enablePushBtn"),
  installHint: document.getElementById("installHint"),
  authStatus: document.getElementById("authStatus"),
  logoutBtn: document.getElementById("logoutBtn"),
  registerForm: document.getElementById("registerForm"),
  registerChallengePrompt: document.getElementById("registerChallengePrompt"),
  loginForm: document.getElementById("loginForm"),
  createChallengeTemplatesBtn: document.getElementById("createChallengeTemplatesBtn"),
  todayLimit: document.getElementById("todayLimit"),
  monthMeta: document.getElementById("monthMeta"),
  monthProgress: document.getElementById("monthProgress"),
  progressBar: document.getElementById("progressBar"),
  reminderList: document.getElementById("reminderList"),
  challengeReminderList: document.getElementById("challengeReminderList"),
  recurringList: document.getElementById("recurringList"),
  riskList: document.getElementById("riskList"),
  topCategoryList: document.getElementById("topCategoryList"),
  challengeListHome: document.getElementById("challengeListHome"),
  challengeListMine: document.getElementById("challengeListMine"),
  expenseForm: document.getElementById("expenseForm"),
  expenseCategory: document.getElementById("expenseCategory"),
  expenseList: document.getElementById("expenseList"),
  voiceForm: document.getElementById("voiceForm"),
  voiceTextInput: document.getElementById("voiceTextInput"),
  startVoiceBtn: document.getElementById("startVoiceBtn"),
  ocrForm: document.getElementById("ocrForm"),
  budgetForm: document.getElementById("budgetForm"),
  aiBuyForm: document.getElementById("aiBuyForm"),
  aiResult: document.getElementById("aiResult"),
  registerPasskeyBtn: document.getElementById("registerPasskeyBtn"),
  passkeyCredentialList: document.getElementById("passkeyCredentialList"),
  passkeyLoginBtn: document.getElementById("passkeyLoginBtn"),
  refreshPlaidStatusBtn: document.getElementById("refreshPlaidStatusBtn"),
  plaidStatusText: document.getElementById("plaidStatusText"),
  communityRefreshBtn: document.getElementById("communityRefreshBtn"),
  communityTermsStatus: document.getElementById("communityTermsStatus"),
  communityAcceptTermsBtn: document.getElementById("communityAcceptTermsBtn"),
  communityPostForm: document.getElementById("communityPostForm"),
  communityPostList: document.getElementById("communityPostList"),
  adminModerationPanel: document.getElementById("adminModerationPanel"),
  adminModRefreshBtn: document.getElementById("adminModRefreshBtn"),
  adminModerationFilterForm: document.getElementById("adminModerationFilterForm"),
  adminBulkReportForm: document.getElementById("adminBulkReportForm"),
  adminBulkPostForm: document.getElementById("adminBulkPostForm"),
  adminBulkAlertForm: document.getElementById("adminBulkAlertForm"),
  adminExportReportsBtn: document.getElementById("adminExportReportsBtn"),
  adminExportPostsBtn: document.getElementById("adminExportPostsBtn"),
  adminExportAlertsBtn: document.getElementById("adminExportAlertsBtn"),
  adminExportActionsBtn: document.getElementById("adminExportActionsBtn"),
  adminExportAuthEventsBtn: document.getElementById("adminExportAuthEventsBtn"),
  adminExportJobRunsBtn: document.getElementById("adminExportJobRunsBtn"),
  adminExportUsersBtn: document.getElementById("adminExportUsersBtn"),
  adminModStatsText: document.getElementById("adminModStatsText"),
  adminReportList: document.getElementById("adminReportList"),
  adminLoadMoreReportsBtn: document.getElementById("adminLoadMoreReportsBtn"),
  adminPostList: document.getElementById("adminPostList"),
  adminLoadMorePostsBtn: document.getElementById("adminLoadMorePostsBtn"),
  adminAlertList: document.getElementById("adminAlertList"),
  adminLoadMoreAlertsBtn: document.getElementById("adminLoadMoreAlertsBtn"),
  adminActionList: document.getElementById("adminActionList"),
  adminLoadMoreActionsBtn: document.getElementById("adminLoadMoreActionsBtn"),
  adminAuthEventList: document.getElementById("adminAuthEventList"),
  adminLoadMoreAuthEventsBtn: document.getElementById("adminLoadMoreAuthEventsBtn"),
  adminJobRunList: document.getElementById("adminJobRunList"),
  adminLoadMoreJobRunsBtn: document.getElementById("adminLoadMoreJobRunsBtn"),
  adminRunSubJobBtn: document.getElementById("adminRunSubJobBtn"),
  adminRunChallengeJobBtn: document.getElementById("adminRunChallengeJobBtn"),
  adminRunDigestJobBtn: document.getElementById("adminRunDigestJobBtn"),
  adminRunDbJobBtn: document.getElementById("adminRunDbJobBtn"),
  adminUserFilterForm: document.getElementById("adminUserFilterForm"),
  adminBulkUserForm: document.getElementById("adminBulkUserForm"),
  adminUserList: document.getElementById("adminUserList"),
  adminLoadMoreUsersBtn: document.getElementById("adminLoadMoreUsersBtn"),
  adminAiConfigCard: document.getElementById("adminAiConfigCard"),
  adminAiConfigStatus: document.getElementById("adminAiConfigStatus"),
  adminAiConfigMeta: document.getElementById("adminAiConfigMeta"),
  adminAiConfigForm: document.getElementById("adminAiConfigForm"),
  adminAiConfigTestBtn: document.getElementById("adminAiConfigTestBtn"),
  adminAiConfigTestStatus: document.getElementById("adminAiConfigTestStatus"),
  exportPrivacyBtn: document.getElementById("exportPrivacyBtn"),
  deleteAccountForm: document.getElementById("deleteAccountForm"),
  wishlistForm: document.getElementById("wishlistForm"),
  wishlistList: document.getElementById("wishlistList"),
  subscriptionForm: document.getElementById("subscriptionForm"),
  subscriptionList: document.getElementById("subscriptionList"),
  splitForm: document.getElementById("splitForm"),
  splitList: document.getElementById("splitList"),
  challengeForm: document.getElementById("challengeForm"),
  savingsGoalForm: document.getElementById("savingsGoalForm"),
  savingsGoalList: document.getElementById("savingsGoalList"),
  priceWatchForm: document.getElementById("priceWatchForm"),
  priceWatchList: document.getElementById("priceWatchList"),
  impulseGuardForm: document.getElementById("impulseGuardForm"),
  impulseGuardList: document.getElementById("impulseGuardList"),
  householdCreateForm: document.getElementById("householdCreateForm"),
  householdJoinForm: document.getElementById("householdJoinForm"),
  householdInfo: document.getElementById("householdInfo"),
  refreshHouseholdInviteBtn: document.getElementById("refreshHouseholdInviteBtn"),
  leaveHouseholdBtn: document.getElementById("leaveHouseholdBtn"),
  dataSharingForm: document.getElementById("dataSharingForm"),
  dataSharingList: document.getElementById("dataSharingList"),
  toast: document.getElementById("toast"),
};

function formatCurrency(value) {
  return `¥${Number(value || 0).toFixed(2)}`;
}

function showToast(text) {
  if (!els.toast) return;
  els.toast.textContent = text;
  els.toast.classList.add("show");
  clearTimeout(showToast.tid);
  showToast.tid = setTimeout(() => els.toast.classList.remove("show"), 1800);
}

function base64UrlToBuffer(base64url) {
  const base64 = String(base64url || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(String(base64url || "").length / 4) * 4, "=");
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes.buffer;
}

function bufferToBase64Url(buffer) {
  const bytes = new Uint8Array(buffer);
  let str = "";
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function toPublicKeyCredentialDescriptorArray(items) {
  return (items || []).map((x) => ({
    ...x,
    id: base64UrlToBuffer(x.id),
  }));
}

function publicKeyCredentialToJSON(credential) {
  if (credential instanceof Array) {
    return credential.map(publicKeyCredentialToJSON);
  }
  if (credential instanceof ArrayBuffer) {
    return bufferToBase64Url(credential);
  }
  if (credential && typeof credential === "object") {
    const obj = {};
    for (const [key, value] of Object.entries(credential)) {
      obj[key] = publicKeyCredentialToJSON(value);
    }
    return obj;
  }
  return credential;
}

function setAuthStatus() {
  if (state.user) {
    const tags = [];
    if (Number(state.user.is_admin || 0) === 1) tags.push("管理员");
    if (state.runtimeMode === "local") tags.push("离线本地模式");
    els.authStatus.textContent = `已登录：${state.user.email}${tags.length ? `（${tags.join(" / ")}）` : ""}`;
    els.logoutBtn.style.display = "inline-block";
  } else {
    els.authStatus.textContent = "未登录";
    els.logoutBtn.style.display = "none";
  }
  const isAdmin = Number(state.user?.is_admin || 0) === 1;
  if (els.adminModerationPanel) {
    els.adminModerationPanel.style.display = isAdmin ? "block" : "none";
  }
  if (els.adminAiConfigCard) {
    els.adminAiConfigCard.style.display = isAdmin ? "block" : "none";
  }
  renderPushControls();
}

function renderPushControls() {
  if (!els.enablePushBtn) return;
  const enabled = Boolean(state.pushConfig?.enabled);
  const canShow = Boolean(state.user && enabled && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window);
  els.enablePushBtn.style.display = canShow ? "inline-block" : "none";
  if (!canShow) return;
  if (Notification.permission === "granted") {
    els.enablePushBtn.textContent = "推送已开启";
  } else if (Notification.permission === "denied") {
    els.enablePushBtn.textContent = "推送被浏览器禁用";
  } else {
    els.enablePushBtn.textContent = "开启推送提醒";
  }
}

function renderPasskeys() {
  if (!els.passkeyCredentialList) return;
  const nodes = (state.passkeyCredentials || []).map((item) => {
    const li = liText([
      `${item.credential_id}`,
      `${item.device_type || "device"}${Number(item.backed_up) === 1 ? " · backed up" : ""}`,
      `last used: ${item.last_used_at ? new Date(item.last_used_at).toLocaleString() : "never"}`,
    ]);
    const row = document.createElement("div");
    row.className = "action-row";
    const removeBtn = document.createElement("button");
    removeBtn.className = "ghost-btn";
    removeBtn.textContent = "删除";
    removeBtn.addEventListener("click", async () => {
      await api(`/api/passkey/credentials/${item.id}`, { method: "DELETE" });
      showToast("Passkey 已删除");
      await refreshPasskeys();
    });
    row.appendChild(removeBtn);
    li.appendChild(row);
    return li;
  });
  listSet(els.passkeyCredentialList, nodes, "尚未注册 Passkey。");
}

function renderPlaidStatus() {
  if (!els.plaidStatusText) return;
  if (!state.plaidStatus) {
    els.plaidStatusText.textContent = "未检测";
    return;
  }
  if (!state.plaidStatus.enabled) {
    els.plaidStatusText.textContent = "云端银行同步未配置（需设置 Plaid 环境变量）。";
    return;
  }
  const lastSyncText = state.plaidStatus.lastSyncedAt
    ? `最近同步：${new Date(state.plaidStatus.lastSyncedAt).toLocaleString()}`
    : "最近同步：暂无";
  els.plaidStatusText.textContent = `已启用（${state.plaidStatus.env}），已关联 ${state.plaidStatus.linkedItems} 个账户项，识别到 ${state.plaidStatus.recurringOutflowStreams || 0} 条自动扣款流。${lastSyncText}`;
}

function setToken(token) {
  state.token = token || "";
  if (state.token) {
    localStorage.setItem("end_sure_token", state.token);
  } else {
    localStorage.removeItem("end_sure_token");
  }
}

async function api(url, options = {}) {
  const isForm = options.body instanceof FormData;
  const headers = new Headers(options.headers || {});
  if (!isForm && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (state.token) {
    headers.set("Authorization", `Bearer ${state.token}`);
  }
  const localApi = window.EndSureLocalApi;
  const method = String(options.method || "GET").toUpperCase();

  const withAuthErrorGuard = (status, message) => {
    if (status === 401) {
      setToken("");
      state.user = null;
      setAuthStatus();
    }
    throw new Error(message || "请求失败");
  };

  const callRemote = async () => {
    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      withAuthErrorGuard(res.status, data?.error || "请求失败");
    }
    state.runtimeMode = "remote";
    return data;
  };

  const callLocal = async () => {
    if (!localApi?.request) throw new Error("本地离线能力不可用");
    try {
      const data = await localApi.request({
        url,
        method,
        headers,
        body: options.body,
        isForm,
      });
      state.runtimeMode = "local";
      return data;
    } catch (error) {
      withAuthErrorGuard(error?.status || 400, error?.message || "本地请求失败");
    }
  };

  if (window.location.protocol === "file:" && localApi?.request) {
    return callLocal();
  }

  try {
    return await callRemote();
  } catch (error) {
    const isNetworkError =
      error instanceof TypeError ||
      /Failed to fetch|NetworkError|Load failed/i.test(String(error?.message || ""));
    if (isNetworkError && localApi?.request) {
      return callLocal();
    }
    throw error;
  }
}

function listSet(listEl, nodes, emptyText) {
  listEl.replaceChildren();
  if (nodes.length === 0) {
    const li = document.createElement("li");
    li.textContent = emptyText;
    listEl.appendChild(li);
    return;
  }
  for (const node of nodes) {
    listEl.appendChild(node);
  }
}

function liText(lines) {
  const li = document.createElement("li");
  for (const line of lines) {
    if (!line) continue;
    const div = document.createElement("div");
    div.textContent = line;
    li.appendChild(div);
  }
  return li;
}

function parseIdCsv(text) {
  return [...new Set(
    String(text || "")
      .split(",")
      .map((x) => Number(x.trim()))
      .filter((x) => Number.isInteger(x) && x > 0)
  )];
}

function renderCategories() {
  els.expenseCategory.replaceChildren();
  for (const c of state.categories) {
    const op = document.createElement("option");
    op.value = String(c.id);
    op.textContent = c.name;
    els.expenseCategory.appendChild(op);
  }
}

function renderSummary() {
  if (!state.summary) return;
  const s = state.summary;
  els.todayLimit.textContent = formatCurrency(s.todayRecommendedLimit);
  els.monthMeta.textContent = `本月还剩 ${formatCurrency(s.monthRemaining)}，距离月底还有 ${s.daysLeft} 天`;
  els.monthProgress.textContent = `已花 ${formatCurrency(s.monthSpent)} / 预算 ${formatCurrency(s.totalBudget)}`;

  const progress = s.totalBudget > 0 ? Math.min(100, (s.monthSpent / s.totalBudget) * 100) : 0;
  els.progressBar.style.width = `${progress.toFixed(1)}%`;

  const reminders = (s.reminders || []).map((r) =>
    liText([`${r.name} 将在 ${r.daysLeft} 天后扣费 ${formatCurrency(r.amount)}（${r.billingDate}）`])
  );
  if (s.monthRemaining < 0) {
    reminders.unshift(liText(["你本月已超预算，建议立刻进入低消费模式。"]));
  }
  listSet(els.reminderList, reminders, "暂无提醒，继续保持。");

  const recurringNodes = (state.recurringDueSoon || []).slice(0, 6).map((r) =>
    liText([
      `${r.merchant_name || r.description || "自动扣款"} · ${formatCurrency(r.last_amount || 0)}`,
      `预计扣款日：${r.predicted_next_date || "待定"}${r.frequency ? ` · ${r.frequency}` : ""}`,
    ])
  );
  listSet(els.recurringList, recurringNodes, "暂无即将到来的自动扣款。");

  const riskNodes = (s.riskAlerts || []).map((x) => liText([`[${String(x.level || "").toUpperCase()}] ${x.message}`]));
  if (state.riskForecast) {
    riskNodes.push(
      liText([
        `预计 ${state.riskForecast.days} 天流出：${formatCurrency(state.riskForecast.projectedOutflow)}`,
        `预计余额：${formatCurrency(state.riskForecast.projectedRemaining)}`,
      ])
    );
  }
  listSet(els.riskList, riskNodes, "当前风险较低。");

  const challengeReminderNodes = (state.challengeReminders || []).map((r) =>
    liText([`${r.message}${r.streak > 0 ? `（已连续 ${r.streak} 天）` : ""}`])
  );
  listSet(els.challengeReminderList, challengeReminderNodes, "今天挑战都已打卡。");

  const topNodes = (s.categoryTotals || [])
    .filter((x) => Number(x.total) > 0)
    .slice(0, 5)
    .map((x) => liText([`${x.name}：${formatCurrency(x.total)}`]));
  listSet(els.topCategoryList, topNodes, "本月还没有消费记录。");

  els.budgetForm.elements.totalBudget.value = s.totalBudget || "";
  els.budgetForm.elements.foodBudget.value = s.categoryBudgets?.food ?? "";
  els.budgetForm.elements.shoppingBudget.value = s.categoryBudgets?.shopping ?? "";
  els.budgetForm.elements.entertainmentBudget.value = s.categoryBudgets?.entertainment ?? "";
  els.budgetForm.elements.transportBudget.value = s.categoryBudgets?.transport ?? "";
}

function renderExpenses() {
  const nodes = state.expenses.map((e) =>
    liText([
      `${e.expense_date} · ${e.category_name || "未分类"} · ${formatCurrency(e.amount)}`,
      e.note ? `备注：${e.note}` : "",
    ])
  );
  listSet(els.expenseList, nodes, "本月暂无消费记录。");
}

function renderWishlist() {
  const nodes = state.wishlist.map((w) => {
    const li = liText([
      `${w.item_name} · ${formatCurrency(w.price)}`,
      `状态：${w.status} · 冷静截止：${new Date(w.cooldown_until).toLocaleString()}`,
    ]);

    if (Number(w.can_decide) === 1 && w.status === "cooling") {
      const row = document.createElement("div");
      row.className = "action-row";
      const buyBtn = document.createElement("button");
      buyBtn.className = "ghost-btn";
      buyBtn.textContent = "标记已买";
      buyBtn.addEventListener("click", () => updateWishlistStatus(w.id, "bought"));
      const skipBtn = document.createElement("button");
      skipBtn.className = "ghost-btn";
      skipBtn.textContent = "决定不买";
      skipBtn.addEventListener("click", () => updateWishlistStatus(w.id, "skipped"));
      row.append(buyBtn, skipBtn);
      li.appendChild(row);
    }
    return li;
  });
  listSet(els.wishlistList, nodes, "冷静清单还是空的。");
}

function renderSubscriptions() {
  const nodes = state.subscriptions.map((s) => {
    const li = liText([
      `${s.name} · ${formatCurrency(s.amount)} · 每月 ${s.billing_day} 日`,
      `${Number(s.is_active) === 1 ? "活跃" : "已停用"}${s.last_used_at ? ` · 最近使用：${s.last_used_at}` : ""}`,
    ]);

    const row = document.createElement("div");
    row.className = "action-row";
    const toggle = document.createElement("button");
    toggle.className = "ghost-btn";
    toggle.textContent = Number(s.is_active) === 1 ? "停用订阅" : "恢复订阅";
    toggle.addEventListener("click", () =>
      patchSubscription(s.id, { is_active: Number(s.is_active) === 1 ? 0 : 1 })
    );

    const used = document.createElement("button");
    used.className = "ghost-btn";
    used.textContent = "标记今天使用";
    used.addEventListener("click", () =>
      patchSubscription(s.id, { last_used_at: new Date().toISOString().slice(0, 10) })
    );

    row.append(toggle, used);
    li.appendChild(row);
    return li;
  });

  listSet(els.subscriptionList, nodes, "暂无订阅。");
}

function renderSplits() {
  const nodes = state.splits.map((b) => {
    const members = (b.members || [])
      .map((m) => `${m.member_name}：应付 ${formatCurrency(m.amount)} / 已付 ${formatCurrency(m.paid_amount)}`)
      .join("；");
    return liText([`${b.title} · 总额 ${formatCurrency(b.total_amount)}`, members || ""]);
  });
  listSet(els.splitList, nodes, "暂无分账记录。");
}

function renderSavingsGoals() {
  if (!els.savingsGoalList) return;
  const nodes = state.savingsGoals.map((g) => {
    const li = liText([
      `${g.name} · 已存 ${formatCurrency(g.current_amount)} / 目标 ${formatCurrency(g.target_amount)}`,
      `进度：${Number(g.progress || 0).toFixed(1)}% · 剩余 ${formatCurrency(g.remaining_amount || 0)}`,
      g.target_date ? `目标日期：${g.target_date}` : "",
    ]);
    const row = document.createElement("div");
    row.className = "action-row";
    const addBtn = document.createElement("button");
    addBtn.className = "ghost-btn";
    addBtn.textContent = "+100";
    addBtn.addEventListener("click", () => patchSavingsGoal(g.id, { increment: 100 }));
    const pauseBtn = document.createElement("button");
    pauseBtn.className = "ghost-btn";
    pauseBtn.textContent = g.status === "active" ? "暂停" : "激活";
    pauseBtn.addEventListener("click", () => patchSavingsGoal(g.id, { status: g.status === "active" ? "paused" : "active" }));
    row.append(addBtn, pauseBtn);
    li.appendChild(row);
    return li;
  });
  listSet(els.savingsGoalList, nodes, "还没有储蓄目标。");
}

function renderPriceWatch() {
  if (!els.priceWatchList) return;
  const nodes = state.priceWatchItems.map((w) => {
    const li = liText([
      `${w.item_name} · 目标 ${formatCurrency(w.target_price)}${w.current_price ? ` · 当前 ${formatCurrency(w.current_price)}` : ""}`,
      `状态：${w.status}${w.source ? ` · 来源：${w.source}` : ""}`,
    ]);
    const row = document.createElement("div");
    row.className = "action-row";
    const updateBtn = document.createElement("button");
    updateBtn.className = "ghost-btn";
    updateBtn.textContent = "更新现价";
    updateBtn.addEventListener("click", async () => {
      const val = window.prompt("输入当前价格", w.current_price ? String(w.current_price) : "");
      if (!val) return;
      const num = Number(val);
      if (!Number.isFinite(num) || num <= 0) {
        showToast("价格不合法");
        return;
      }
      await api(`/api/price-watch/${w.id}`, { method: "PATCH", body: JSON.stringify({ currentPrice: num }) });
      state.priceWatchItems = await api("/api/price-watch");
      renderPriceWatch();
    });
    row.appendChild(updateBtn);
    li.appendChild(row);
    return li;
  });
  listSet(els.priceWatchList, nodes, "还没有价格观察项。");
}

function renderImpulseGuards() {
  if (!els.impulseGuardList) return;
  const nodes = state.impulseGuards.map((g) => {
    const li = liText([
      `${g.item_name} · 价格 ${formatCurrency(g.price)} · 阈值 ${formatCurrency(g.threshold)}`,
      `状态：${g.decision} · 冷静截止：${new Date(g.cooling_until).toLocaleString()}`,
      g.note ? `备注：${g.note}` : "",
    ]);
    if (Number(g.can_decide) === 1 && g.decision === "pending") {
      const row = document.createElement("div");
      row.className = "action-row";
      const buyBtn = document.createElement("button");
      buyBtn.className = "ghost-btn";
      buyBtn.textContent = "还是买了";
      buyBtn.addEventListener("click", () => patchImpulseGuard(g.id, { decision: "bought" }));
      const skipBtn = document.createElement("button");
      skipBtn.className = "ghost-btn";
      skipBtn.textContent = "决定不买";
      skipBtn.addEventListener("click", () => patchImpulseGuard(g.id, { decision: "skipped" }));
      row.append(buyBtn, skipBtn);
      li.appendChild(row);
    }
    return li;
  });
  listSet(els.impulseGuardList, nodes, "还没有冲动守卫记录。");
}

function renderHousehold() {
  if (!els.householdInfo) return;
  const h = state.household;
  els.householdInfo.replaceChildren();
  if (!h) {
    const p = document.createElement("p");
    p.className = "small";
    p.textContent = "你还没有加入家庭预算。";
    els.householdInfo.appendChild(p);
    if (els.refreshHouseholdInviteBtn) els.refreshHouseholdInviteBtn.style.display = "none";
    if (els.leaveHouseholdBtn) els.leaveHouseholdBtn.style.display = "none";
    return;
  }
  const summary = document.createElement("div");
  summary.className = "small";
  summary.textContent = `家庭：${h.name} · 邀请码：${h.inviteCode} · 本月总支出 ${formatCurrency(h.monthSpentTotal)}`;
  els.householdInfo.appendChild(summary);

  const ul = document.createElement("ul");
  ul.className = "list";
  for (const member of h.members || []) {
    const li = document.createElement("li");
    li.textContent = `${member.nickname || member.email}（${member.role}）· 本月 ${formatCurrency(member.monthSpent)}`;
    ul.appendChild(li);
  }
  els.householdInfo.appendChild(ul);
  if (els.refreshHouseholdInviteBtn) {
    els.refreshHouseholdInviteBtn.style.display = h.myRole === "owner" ? "inline-block" : "none";
  }
  if (els.leaveHouseholdBtn) {
    els.leaveHouseholdBtn.style.display = "inline-block";
  }
}

function renderDataSharingConsents() {
  if (!els.dataSharingList) return;
  const nodes = (state.dataSharingConsents || []).map((c) => {
    const scopes = Array.isArray(c.scopes) ? c.scopes.join(", ") : "";
    const li = liText([
      `${c.provider_name} · 状态：${c.status}`,
      c.purpose ? `用途：${c.purpose}` : "",
      scopes ? `授权范围：${scopes}` : "",
      `授权时间：${c.granted_at}${c.expires_at ? ` · 到期：${c.expires_at}` : ""}`,
    ]);
    const row = document.createElement("div");
    row.className = "action-row";
    const pauseBtn = document.createElement("button");
    pauseBtn.className = "ghost-btn";
    pauseBtn.textContent = c.status === "active" ? "暂停" : "恢复";
    pauseBtn.addEventListener("click", async () => {
      const next = c.status === "active" ? "paused" : "active";
      await api(`/api/data-sharing/consents/${c.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      state.dataSharingConsents = await api("/api/data-sharing/consents");
      renderDataSharingConsents();
    });
    const revokeBtn = document.createElement("button");
    revokeBtn.className = "ghost-btn";
    revokeBtn.textContent = "撤销";
    revokeBtn.addEventListener("click", async () => {
      await api(`/api/data-sharing/consents/${c.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "revoked" }),
      });
      state.dataSharingConsents = await api("/api/data-sharing/consents");
      renderDataSharingConsents();
    });
    row.append(pauseBtn, revokeBtn);
    li.appendChild(row);
    return li;
  });
  listSet(els.dataSharingList, nodes, "暂无第三方数据授权。");
}

function renderChallenges() {
  const nodes = state.challenges.map((c) => {
    const li = liText([
      `${c.title}：${Number(c.progress || 0).toFixed(0)}%`,
      c.metricText || "",
      c.suggestion || "",
      `连续打卡：${c.streak || 0} 天${c.checkedToday ? " · 今日已打卡" : ""}`,
    ]);

    if (!c.checkedToday && c.status === "active") {
      const row = document.createElement("div");
      row.className = "action-row";
      const btn = document.createElement("button");
      btn.className = "ghost-btn";
      btn.textContent = "今日打卡";
      btn.addEventListener("click", async () => {
        await api(`/api/challenges/${c.id}/checkin`, {
          method: "POST",
          body: JSON.stringify({}),
        });
        showToast("打卡成功");
        await refreshData();
      });
      row.appendChild(btn);
      li.appendChild(row);
    }
    return li;
  });

  listSet(els.challengeListHome, nodes.slice(0, 4), "还没有挑战，先创建一个吧。");
  listSet(els.challengeListMine, nodes, "还没有挑战，先创建一个吧。");
}

function renderCommunityTerms() {
  if (!els.communityTermsStatus) return;
  if (!state.token) {
    els.communityTermsStatus.textContent = "请先登录后使用社区功能。";
    return;
  }
  if (!state.communityTerms) {
    els.communityTermsStatus.textContent = "社区规则未加载。";
    return;
  }
  const accepted = Boolean(state.communityTerms.accepted);
  els.communityTermsStatus.textContent = accepted
    ? "你已同意社区规范，可以发帖互动。"
    : "发帖前请先同意社区规范。";
  if (els.communityAcceptTermsBtn) {
    els.communityAcceptTermsBtn.style.display = accepted ? "none" : "inline-block";
  }
}

function renderCommunityPosts() {
  if (!els.communityPostList) return;
  const nodes = (state.communityPosts || []).map((post) => {
    const li = liText([
      `${post.title}`,
      `作者：${post.author_name || "匿名"} · ${new Date(post.created_at).toLocaleString()}`,
      post.content || "",
      `点赞 ${Number(post.like_count || 0)} · 评论 ${Number(post.comment_count || 0)}`,
    ]);

    const comments = (post.comments || []).slice(0, 2);
    for (const comment of comments) {
      const commentLine = document.createElement("div");
      commentLine.className = "small";
      commentLine.textContent = `评论 · ${comment.author_name || "匿名"}：${comment.content || ""}`;
      li.appendChild(commentLine);
    }

    const row = document.createElement("div");
    row.className = "action-row";

    const likeBtn = document.createElement("button");
    likeBtn.className = "ghost-btn";
    likeBtn.textContent = Number(post.liked_by_me || 0) === 1 ? "取消点赞" : "点赞";
    likeBtn.addEventListener("click", async () => {
      await api(
        `/api/community/posts/${post.id}/likes`,
        Number(post.liked_by_me || 0) === 1
          ? { method: "DELETE" }
          : { method: "POST", body: JSON.stringify({}) }
      );
      await refreshCommunityData();
    });
    row.appendChild(likeBtn);

    const commentBtn = document.createElement("button");
    commentBtn.className = "ghost-btn";
    commentBtn.textContent = "评论";
    commentBtn.addEventListener("click", async () => {
      const content = window.prompt("输入评论内容");
      if (!content) return;
      await api(`/api/community/posts/${post.id}/comments`, {
        method: "POST",
        body: JSON.stringify({ content: String(content).trim() }),
      });
      await refreshCommunityData();
    });
    row.appendChild(commentBtn);

    const reportBtn = document.createElement("button");
    reportBtn.className = "ghost-btn";
    reportBtn.textContent = "举报";
    reportBtn.addEventListener("click", async () => {
      const reason = window.prompt("请输入举报原因（如：spam/abuse/illegal）", "spam");
      if (!reason) return;
      await api("/api/community/reports", {
        method: "POST",
        body: JSON.stringify({
          targetPostId: Number(post.id),
          reason: String(reason).trim(),
        }),
      });
      showToast("举报已提交");
    });
    row.appendChild(reportBtn);

    if (Number(post.user_id || 0) === Number(state.user?.id || 0)) {
      const deleteBtn = document.createElement("button");
      deleteBtn.className = "ghost-btn";
      deleteBtn.textContent = "删除";
      deleteBtn.addEventListener("click", async () => {
        await api(`/api/community/posts/${post.id}`, {
          method: "PATCH",
          body: JSON.stringify({ action: "delete" }),
        });
        await refreshCommunityData();
      });
      row.appendChild(deleteBtn);
    }

    li.appendChild(row);
    return li;
  });
  listSet(els.communityPostList, nodes, "还没有帖子，来发布第一条吧。");
}

function renderAdminModeration() {
  if (!els.adminModerationPanel || Number(state.user?.is_admin || 0) !== 1) return;
  if (els.adminModerationFilterForm) {
    els.adminModerationFilterForm.elements.reportStatus.value = state.adminFilters.reportStatus || "open";
    els.adminModerationFilterForm.elements.postRisk.value = state.adminFilters.postRisk || "high";
    els.adminModerationFilterForm.elements.postStatus.value = state.adminFilters.postStatus || "all";
    els.adminModerationFilterForm.elements.alertStatus.value = state.adminFilters.alertStatus || "open";
    els.adminModerationFilterForm.elements.logFrom.value = state.adminFilters.logFrom || "";
    els.adminModerationFilterForm.elements.logTo.value = state.adminFilters.logTo || "";
  }
  if (els.adminUserFilterForm) {
    els.adminUserFilterForm.elements.q.value = state.adminFilters.userQ || "";
    els.adminUserFilterForm.elements.role.value = state.adminFilters.userRole || "all";
    els.adminUserFilterForm.elements.suspended.value = state.adminFilters.userSuspended || "all";
  }
  if (els.adminModStatsText) {
    if (!state.adminModStats) {
      els.adminModStatsText.textContent = "未加载";
    } else {
      const s = state.adminModStats;
      els.adminModStatsText.textContent =
        `待处理举报 ${s.openReports} · 隐藏帖 ${s.hiddenPosts} · 停用用户 ${s.suspendedUsers} · ` +
        `高风险帖(7d) ${s.highRiskPosts7d} · 认证失败(24h) ${s.authFailed24h}`;
    }
  }

  const runUserAction = async (userId, action) => {
    const confirmPassword = requestAdminConfirmPassword(`用户操作：${action}`);
    if (!confirmPassword) {
      showToast("已取消管理员二次确认");
      return;
    }
    await api(`/api/admin/mod/users/${userId}`, {
      method: "PATCH",
      body: JSON.stringify({ action, confirmPassword }),
    });
    await refreshCommunityData();
  };

  const reportNodes = (state.adminReports || []).map((item) => {
    const li = liText([
      `#${item.id} · ${item.reason} · ${item.status}`,
      `举报人：${item.reporter_name || ""} · 帖子：${item.post_title || "(无)"}`,
      item.note ? `备注：${item.note}` : "",
    ]);
    const row = document.createElement("div");
    row.className = "action-row";
    const hideBtn = document.createElement("button");
    hideBtn.className = "ghost-btn";
    hideBtn.textContent = "隐藏帖子";
    hideBtn.addEventListener("click", async () => {
      await api(`/api/admin/mod/reports/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "hide_post" }),
      });
      await refreshCommunityData();
    });
    const suspendBtn = document.createElement("button");
    suspendBtn.className = "ghost-btn";
    suspendBtn.textContent = "停用用户";
    suspendBtn.addEventListener("click", async () => {
      await api(`/api/admin/mod/reports/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "suspend_user" }),
      });
      await refreshCommunityData();
    });
    const dismissBtn = document.createElement("button");
    dismissBtn.className = "ghost-btn";
    dismissBtn.textContent = "驳回";
    dismissBtn.addEventListener("click", async () => {
      await api(`/api/admin/mod/reports/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "dismiss" }),
      });
      await refreshCommunityData();
    });
    row.append(hideBtn, suspendBtn, dismissBtn);
    li.appendChild(row);
    return li;
  });
  listSet(els.adminReportList, reportNodes, "暂无举报。");
  if (els.adminLoadMoreReportsBtn) {
    els.adminLoadMoreReportsBtn.style.display = state.adminPaging.reports?.hasMore ? "inline-block" : "none";
  }

  const postNodes = (state.adminRiskPosts || []).map((post) => {
    const li = liText([
      `#${post.id} · 风险 ${post.risk_level} · 状态 ${post.moderation_status}`,
      `${post.title || ""}`,
      `作者：${post.author_name || ""} (ID: ${post.author_id})`,
    ]);
    const row = document.createElement("div");
    row.className = "action-row";
    const hideBtn = document.createElement("button");
    hideBtn.className = "ghost-btn";
    hideBtn.textContent = "隐藏";
    hideBtn.addEventListener("click", async () => {
      await api(`/api/admin/mod/posts/${post.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "hide" }),
      });
      await refreshCommunityData();
    });
    const restoreBtn = document.createElement("button");
    restoreBtn.className = "ghost-btn";
    restoreBtn.textContent = "恢复";
    restoreBtn.addEventListener("click", async () => {
      await api(`/api/admin/mod/posts/${post.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "restore" }),
      });
      await refreshCommunityData();
    });
    const deleteBtn = document.createElement("button");
    deleteBtn.className = "ghost-btn";
    deleteBtn.textContent = "删除";
    deleteBtn.addEventListener("click", async () => {
      await api(`/api/admin/mod/posts/${post.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "hard_delete" }),
      });
      await refreshCommunityData();
    });
    row.append(hideBtn, restoreBtn, deleteBtn);
    li.appendChild(row);
    return li;
  });
  listSet(els.adminPostList, postNodes, "暂无帖子。");
  if (els.adminLoadMorePostsBtn) {
    els.adminLoadMorePostsBtn.style.display = state.adminPaging.posts?.hasMore ? "inline-block" : "none";
  }

  const alertNodes = (state.adminAlerts || []).map((alert) => {
    const li = liText([
      `#${alert.id} · ${alert.severity} · ${alert.status}`,
      `${alert.title || ""}`,
      `${alert.summary || ""}`,
    ]);
    const row = document.createElement("div");
    row.className = "action-row";
    const seenBtn = document.createElement("button");
    seenBtn.className = "ghost-btn";
    seenBtn.textContent = "标记 Seen";
    seenBtn.addEventListener("click", async () => {
      await api(`/api/admin/mod/alerts/${alert.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "seen" }),
      });
      await refreshCommunityData();
    });
    const resolveBtn = document.createElement("button");
    resolveBtn.className = "ghost-btn";
    resolveBtn.textContent = "标记 Resolved";
    resolveBtn.addEventListener("click", async () => {
      await api(`/api/admin/mod/alerts/${alert.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "resolved" }),
      });
      await refreshCommunityData();
    });
    row.append(seenBtn, resolveBtn);
    li.appendChild(row);
    return li;
  });
  listSet(els.adminAlertList, alertNodes, "暂无告警。");
  if (els.adminLoadMoreAlertsBtn) {
    els.adminLoadMoreAlertsBtn.style.display = state.adminPaging.alerts?.hasMore ? "inline-block" : "none";
  }

  const actionNodes = (state.adminActions || []).map((action) =>
    liText([
      `#${action.id} · ${action.action}`,
      `管理员：${action.admin_name || ""} · 目标：${action.target_type}#${action.target_id}`,
      `${action.created_at}`,
      action.note ? `备注：${action.note}` : "",
    ])
  );
  listSet(els.adminActionList, actionNodes, "暂无审核动作日志。");
  if (els.adminLoadMoreActionsBtn) {
    els.adminLoadMoreActionsBtn.style.display = state.adminPaging.actions?.hasMore ? "inline-block" : "none";
  }

  const authEventNodes = (state.adminAuthEvents || []).map((evt) =>
    liText([
      `${evt.event_type} · ${evt.result} · ${evt.email || ""}`,
      `IP: ${evt.ip || "-"} · ${evt.created_at}`,
      evt.details ? `详情：${evt.details}` : "",
    ])
  );
  listSet(els.adminAuthEventList, authEventNodes, "暂无认证事件。");
  if (els.adminLoadMoreAuthEventsBtn) {
    els.adminLoadMoreAuthEventsBtn.style.display = state.adminPaging.authEvents?.hasMore ? "inline-block" : "none";
  }

  const runNodes = (state.adminJobRuns || []).map((run) =>
    liText([
      `${run.job_name} · ${run.status} · ${run.duration_ms || 0}ms`,
      `${run.created_at}`,
      run.details ? `详情：${run.details}` : "",
    ])
  );
  listSet(els.adminJobRunList, runNodes, "暂无任务运行记录。");
  if (els.adminLoadMoreJobRunsBtn) {
    els.adminLoadMoreJobRunsBtn.style.display = state.adminPaging.jobRuns?.hasMore ? "inline-block" : "none";
  }

  const userNodes = (state.adminUsers || []).map((user) => {
    const li = liText([
      `#${user.id} · ${user.nickname || "(无昵称)"} · ${user.email}`,
      `角色：${Number(user.is_admin || 0) === 1 ? "admin" : "user"} · 停用：${Number(user.is_suspended || 0) === 1 ? "yes" : "no"}`,
      `24h失败登录：${Number(user.failed_auth_24h || 0)}`,
    ]);
    const row = document.createElement("div");
    row.className = "action-row";
    const suspendBtn = document.createElement("button");
    suspendBtn.className = "ghost-btn";
    suspendBtn.textContent = Number(user.is_suspended || 0) === 1 ? "解除停用" : "停用用户";
    suspendBtn.addEventListener("click", async () => {
      await runUserAction(user.id, Number(user.is_suspended || 0) === 1 ? "unsuspend" : "suspend");
    });
    const grantBtn = document.createElement("button");
    grantBtn.className = "ghost-btn";
    grantBtn.textContent = Number(user.is_admin || 0) === 1 ? "撤销管理员" : "授予管理员";
    grantBtn.addEventListener("click", async () => {
      await runUserAction(user.id, Number(user.is_admin || 0) === 1 ? "revoke_admin" : "grant_admin");
    });
    row.append(suspendBtn, grantBtn);
    li.appendChild(row);
    return li;
  });
  listSet(els.adminUserList, userNodes, "暂无用户记录。");
  if (els.adminLoadMoreUsersBtn) {
    els.adminLoadMoreUsersBtn.style.display = state.adminPaging.users?.hasMore ? "inline-block" : "none";
  }
}

function renderAdminAiConfig() {
  if (!els.adminAiConfigStatus) return;
  if (Number(state.user?.is_admin || 0) !== 1) {
    els.adminAiConfigStatus.textContent = "仅管理员可用。";
    if (els.adminAiConfigMeta) els.adminAiConfigMeta.textContent = "-";
    if (els.adminAiConfigTestStatus) els.adminAiConfigTestStatus.textContent = "未测试";
    return;
  }
  if (!state.adminAiConfig) {
    els.adminAiConfigStatus.textContent = "配置未加载。";
    if (els.adminAiConfigMeta) els.adminAiConfigMeta.textContent = "-";
    return;
  }
  els.adminAiConfigStatus.textContent =
    `当前 Provider: ${state.adminAiConfig.provider} · Model: ${state.adminAiConfig.model} · ` +
    `Base URL: ${state.adminAiConfig.baseUrl} · API Key: ${
      state.adminAiConfig.hasApiKey ? state.adminAiConfig.apiKeyMask || "已配置" : "未配置"
    }`;
  if (els.adminAiConfigMeta) {
    const updatedAt = state.adminAiConfig.updatedAt || "-";
    const updatedBy = state.adminAiConfig.updatedBy || "-";
    els.adminAiConfigMeta.textContent = `最近更新：${updatedAt} · 操作者：${updatedBy}`;
  }
  if (els.adminAiConfigTestStatus) {
    els.adminAiConfigTestStatus.textContent = state.adminAiConfigTestStatus || "未测试";
  }
  if (els.adminAiConfigForm) {
    els.adminAiConfigForm.elements.provider.value = state.adminAiConfig.provider || "";
    els.adminAiConfigForm.elements.baseUrl.value = state.adminAiConfig.baseUrl || "";
    els.adminAiConfigForm.elements.model.value = state.adminAiConfig.model || "";
  }
}

function renderRegisterChallenge() {
  if (!els.registerChallengePrompt || !els.registerForm) return;
  const answerInput = els.registerForm.elements.challengeAnswer;
  if (!answerInput) return;
  const challenge = state.registerChallenge;
  if (!challenge || challenge.enabled === false) {
    els.registerChallengePrompt.textContent = "当前无需挑战题";
    answerInput.required = false;
    answerInput.disabled = true;
    answerInput.value = "";
    return;
  }
  els.registerChallengePrompt.textContent = `请先完成人机校验：${challenge.prompt}`;
  answerInput.required = true;
  answerInput.disabled = false;
}

async function refreshRegisterChallenge() {
  try {
    const challenge = await api("/api/auth/register/challenge");
    state.registerChallenge = challenge || null;
  } catch (_error) {
    state.registerChallenge = null;
  }
  state.registerFormStartedAt = Date.now();
  renderRegisterChallenge();
}

function renderAi(result) {
  els.aiResult.replaceChildren();
  const title = document.createElement("strong");
  title.textContent = result.decision || "建议";
  els.aiResult.appendChild(title);
  if (result.source) {
    const source = document.createElement("div");
    source.className = "small";
    source.textContent = `来源：${result.source === "llm" ? "大模型" : "规则引擎"}`;
    els.aiResult.appendChild(source);
  }

  for (const line of result.analysis || []) {
    const div = document.createElement("div");
    div.textContent = String(line);
    els.aiResult.appendChild(div);
  }
}

function setActiveTab(tab) {
  document.querySelectorAll(".tab").forEach((x) => x.classList.remove("active"));
  const tabBtn = document.querySelector(`.tab[data-tab="${tab}"]`);
  if (tabBtn) tabBtn.classList.add("active");
  document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
  const panel = document.getElementById(`tab-${tab}`);
  if (panel) panel.classList.add("active");
}

async function updateWishlistStatus(id, status) {
  await api(`/api/wishlist/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
  state.wishlist = await api("/api/wishlist");
  renderWishlist();
}

async function patchSubscription(id, payload) {
  await api(`/api/subscriptions/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
  state.subscriptions = await api("/api/subscriptions");
  renderSubscriptions();
}

async function patchSavingsGoal(id, payload) {
  await api(`/api/savings-goals/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
  state.savingsGoals = await api("/api/savings-goals");
  renderSavingsGoals();
}

async function patchImpulseGuard(id, payload) {
  await api(`/api/impulse-guards/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
  state.impulseGuards = await api("/api/impulse-guards");
  renderImpulseGuards();
}

async function refreshPasskeys() {
  if (!state.token) return;
  try {
    state.passkeyCredentials = await api("/api/passkey/credentials");
  } catch (_error) {
    state.passkeyCredentials = [];
  }
  renderPasskeys();
}

async function refreshPlaidStatus() {
  if (!state.token) return;
  try {
    state.plaidStatus = await api("/api/plaid/status");
  } catch (_error) {
    state.plaidStatus = { enabled: false, refreshEnabled: false, linkedItems: 0, recurringOutflowStreams: 0, lastSyncedAt: null };
  }
  renderPlaidStatus();
}

function buildAdminRangeParams() {
  const params = new URLSearchParams();
  const from = String(state.adminFilters.logFrom || "").trim();
  const to = String(state.adminFilters.logTo || "").trim();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  return params;
}

function appendParams(endpoint, extraParams) {
  const params = new URLSearchParams(extraParams || {});
  const suffix = params.toString();
  if (!suffix) return endpoint;
  return `${endpoint}${endpoint.includes("?") ? "&" : "?"}${suffix}`;
}

function withAdminRange(endpoint) {
  return appendParams(endpoint, buildAdminRangeParams());
}

async function downloadAdminCsv(endpoint, fallbackFilename) {
  if (!state.token) throw new Error("请先登录");
  const headers = new Headers({ Authorization: `Bearer ${state.token}` });
  const response = await fetch(endpoint, { method: "GET", headers });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(String(data?.error || "导出失败"));
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fallbackFilename || "export.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function fetchAdminPagedList({ endpoint, listKey, pagingKey, append = false }) {
  const paging = state.adminPaging[pagingKey] || { limit: 40, offset: 0, hasMore: false };
  const offset = append ? Number(paging.offset || 0) : 0;
  const query = `${endpoint}${endpoint.includes("?") ? "&" : "?"}paged=true&limit=${paging.limit}&offset=${offset}`;
  const response = await api(query).catch(() => null);
  const items = Array.isArray(response?.items) ? response.items : [];
  const hasMore = Boolean(response?.page?.hasMore);
  const nextOffset = Number(response?.page?.offset || offset) + items.length;
  state.adminPaging[pagingKey] = {
    ...paging,
    offset: nextOffset,
    hasMore,
  };
  state[listKey] = append ? [...(state[listKey] || []), ...items] : items;
}

async function refreshCommunityData() {
  if (!state.token) {
    state.communityTerms = null;
    state.communityPosts = [];
    state.adminModStats = null;
    state.adminReports = [];
    state.adminRiskPosts = [];
    state.adminAlerts = [];
    state.adminActions = [];
    state.adminAuthEvents = [];
    state.adminJobRuns = [];
    state.adminUsers = [];
    state.adminPaging = createDefaultAdminPaging();
    renderCommunityTerms();
    renderCommunityPosts();
    renderAdminModeration();
    return;
  }
  try {
    state.communityTerms = await api("/api/community/terms");
  } catch (_error) {
    state.communityTerms = null;
  }
  try {
    state.communityPosts = await api("/api/community/posts?limit=30");
  } catch (_error) {
    state.communityPosts = [];
  }
  if (Number(state.user?.is_admin || 0) === 1) {
    const filters = state.adminFilters || {};
    const reportStatus = filters.reportStatus || "open";
    const postRisk = filters.postRisk || "high";
    const postStatus = filters.postStatus || "all";
    const alertStatus = filters.alertStatus || "open";
    const userRole = filters.userRole || "all";
    const userSuspended = filters.userSuspended || "all";
    const userQ = String(filters.userQ || "").trim();
    const userQuery = new URLSearchParams({
      role: userRole,
      suspended: userSuspended,
      limit: "60",
    });
    if (userQ) userQuery.set("q", userQ);
    const rangeParams = buildAdminRangeParams();
    for (const [k, v] of rangeParams.entries()) {
      userQuery.set(k, v);
    }

    state.adminModStats = await api("/api/admin/mod/stats").catch(() => null);
    await Promise.all([
      fetchAdminPagedList({
        endpoint: withAdminRange(`/api/admin/mod/reports?status=${encodeURIComponent(reportStatus)}`),
        listKey: "adminReports",
        pagingKey: "reports",
      }),
      fetchAdminPagedList({
        endpoint: withAdminRange(`/api/admin/mod/posts?risk=${encodeURIComponent(postRisk)}&status=${encodeURIComponent(postStatus)}`),
        listKey: "adminRiskPosts",
        pagingKey: "posts",
      }),
      fetchAdminPagedList({
        endpoint: `/api/admin/users?${userQuery.toString()}`,
        listKey: "adminUsers",
        pagingKey: "users",
      }),
      fetchAdminPagedList({
        endpoint: withAdminRange(`/api/admin/mod/alerts?status=${encodeURIComponent(alertStatus)}`),
        listKey: "adminAlerts",
        pagingKey: "alerts",
      }),
      fetchAdminPagedList({
        endpoint: withAdminRange("/api/admin/mod/actions"),
        listKey: "adminActions",
        pagingKey: "actions",
      }),
      fetchAdminPagedList({
        endpoint: withAdminRange("/api/admin/security/auth-events?type=all"),
        listKey: "adminAuthEvents",
        pagingKey: "authEvents",
      }),
      fetchAdminPagedList({
        endpoint: withAdminRange("/api/admin/jobs/runs"),
        listKey: "adminJobRuns",
        pagingKey: "jobRuns",
      }),
    ]);
  } else {
    state.adminModStats = null;
    state.adminReports = [];
    state.adminRiskPosts = [];
    state.adminAlerts = [];
    state.adminActions = [];
    state.adminAuthEvents = [];
    state.adminJobRuns = [];
    state.adminUsers = [];
    state.adminPaging = createDefaultAdminPaging();
  }
  renderCommunityTerms();
  renderCommunityPosts();
  renderAdminModeration();
}

async function refreshAdminAiConfig() {
  if (!state.token || Number(state.user?.is_admin || 0) !== 1) {
    state.adminAiConfig = null;
    state.adminAiConfigTestStatus = "未测试";
    renderAdminAiConfig();
    return;
  }
  try {
    state.adminAiConfig = await api("/api/admin/ai/config");
    state.adminAiConfigTestStatus = "未测试";
  } catch (_error) {
    state.adminAiConfig = null;
    state.adminAiConfigTestStatus = "未测试";
  }
  renderAdminAiConfig();
}

function requestAdminConfirmPassword(actionLabel = "本次管理员操作") {
  const value = window.prompt(`为安全起见，请输入当前账号密码以确认：${actionLabel}`);
  if (value === null) {
    return "";
  }
  const confirmPassword = String(value || "").trim();
  if (!confirmPassword) {
    return "";
  }
  return confirmPassword;
}

async function triggerAdminJob(jobName, label) {
  const confirmPassword = requestAdminConfirmPassword(label);
  if (!confirmPassword) {
    showToast("已取消管理员二次确认");
    return;
  }
  await api("/api/admin/jobs/run", {
    method: "POST",
    body: JSON.stringify({ jobName, confirmPassword }),
  });
  await refreshCommunityData();
  showToast(`${label} 已触发`);
}

async function enablePushNotifications() {
  if (!state.user) {
    showToast("请先登录");
    return;
  }
  if (!state.pushConfig?.enabled) {
    showToast("服务端未开启推送");
    return;
  }
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    showToast("当前环境不支持推送");
    return;
  }

  const registration = await navigator.serviceWorker.ready;
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    showToast("浏览器未授权通知");
    renderPushControls();
    return;
  }
  const existing = await registration.pushManager.getSubscription();
  if (existing) {
    await existing.unsubscribe().catch(() => {});
  }
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: base64UrlToBuffer(state.pushConfig.vapidPublicKey),
  });
  await api("/api/push/subscribe", {
    method: "POST",
    body: JSON.stringify({ subscription: subscription.toJSON() }),
  });
  await api("/api/push/test", {
    method: "POST",
    body: JSON.stringify({ body: "Push is active on this device." }),
  });
  showToast("推送已开启，已发送测试消息");
  renderPushControls();
}

async function registerPasskeyForCurrentUser() {
  if (!state.user) {
    showToast("请先登录");
    return;
  }
  if (!window.PublicKeyCredential) {
    showToast("当前浏览器不支持 Passkey");
    return;
  }
  const options = await api("/api/passkey/register/options");
  const publicKey = {
    ...options,
    challenge: base64UrlToBuffer(options.challenge),
    user: {
      ...options.user,
      id: base64UrlToBuffer(options.user.id),
    },
    excludeCredentials: toPublicKeyCredentialDescriptorArray(options.excludeCredentials),
  };
  const credential = await navigator.credentials.create({ publicKey });
  const response = publicKeyCredentialToJSON(credential);
  await api("/api/passkey/register/verify", {
    method: "POST",
    body: JSON.stringify({ response }),
  });
  await refreshPasskeys();
  showToast("Passkey 注册成功");
}

async function signInWithPasskey() {
  if (!window.PublicKeyCredential) {
    showToast("当前浏览器不支持 Passkey");
    return;
  }
  const email = els.loginForm?.elements?.email?.value?.trim();
  if (!email) {
    showToast("请先输入登录邮箱");
    return;
  }
  const options = await api("/api/auth/passkey/options", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
  const publicKey = {
    ...options,
    challenge: base64UrlToBuffer(options.challenge),
    allowCredentials: toPublicKeyCredentialDescriptorArray(options.allowCredentials),
  };
  const credential = await navigator.credentials.get({ publicKey });
  const response = publicKeyCredentialToJSON(credential);
  const login = await api("/api/auth/passkey/verify", {
    method: "POST",
    body: JSON.stringify({ email, response }),
  });
  setToken(login.token);
  state.user = login.user;
  setAuthStatus();
  await refreshData();
  showToast("Passkey 登录成功");
}

async function exportPrivacyData() {
  const payload = await api("/api/privacy/export");
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `endsure-export-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast("数据导出已生成");
}

async function deleteMyAccount(form) {
  if (!state.user) {
    showToast("请先登录");
    return;
  }
  const data = Object.fromEntries(new FormData(form).entries());
  await api("/api/account", {
    method: "DELETE",
    body: JSON.stringify(data),
  });
  form.reset();
  setToken("");
  state.user = null;
  state.summary = null;
  state.expenses = [];
  state.wishlist = [];
  state.subscriptions = [];
  state.splits = [];
  state.recurringDueSoon = [];
  state.riskForecast = null;
  state.savingsGoals = [];
  state.priceWatchItems = [];
  state.impulseGuards = [];
  state.household = null;
  state.dataSharingConsents = [];
  state.challenges = [];
  state.passkeyCredentials = [];
  state.pushConfig = null;
  state.plaidStatus = null;
  state.communityTerms = null;
  state.communityPosts = [];
  state.adminModStats = null;
  state.adminReports = [];
  state.adminRiskPosts = [];
  state.adminAlerts = [];
  state.adminActions = [];
  state.adminAuthEvents = [];
  state.adminJobRuns = [];
  state.adminUsers = [];
  state.adminPaging = createDefaultAdminPaging();
  state.adminAiConfig = null;
  state.adminAiConfigTestStatus = "未测试";
  setAuthStatus();
  renderSummary();
  renderDataSharingConsents();
  renderSavingsGoals();
  renderPriceWatch();
  renderImpulseGuards();
  renderHousehold();
  renderPasskeys();
  renderPlaidStatus();
  renderCommunityTerms();
  renderCommunityPosts();
  renderAdminModeration();
  renderAdminAiConfig();
  showToast("账号已删除");
}

async function refreshData() {
  if (!state.token) return;
  try {
    const dashboard = await api(`/api/dashboard?month=${state.month}`);
    state.summary = dashboard.summary || null;
    state.categories = dashboard.categories || [];
    state.expenses = dashboard.expenses || [];
    state.wishlist = dashboard.wishlist || [];
    state.subscriptions = dashboard.subscriptions || [];
    state.splits = dashboard.splits || [];
    state.recurringDueSoon = dashboard.recurringDueSoon || [];
    state.riskForecast = dashboard.riskForecast || dashboard.summary?.riskForecast || null;
    state.savingsGoals = dashboard.savingsGoals || [];
    state.priceWatchItems = dashboard.priceWatchItems || [];
    state.impulseGuards = dashboard.impulseGuards || [];
    state.household = dashboard.household || null;
    state.dataSharingConsents = dashboard.dataSharingConsents || [];
    state.challenges = dashboard.challenges || [];
    state.pushConfig = dashboard.pushConfig || { enabled: false };
    state.passkeyCredentials = dashboard.passkeys || [];
    state.plaidStatus =
      dashboard.plaidStatus || { enabled: false, refreshEnabled: false, linkedItems: 0, recurringOutflowStreams: 0, lastSyncedAt: null };
    state.challengeReminders = dashboard.challengeReminders || dashboard.summary?.challengeReminders || [];
  } catch (_error) {
    const [
      boot,
      summary,
      expenses,
      wishlist,
      subscriptions,
      splits,
      savingsGoals,
      priceWatchItems,
      impulseGuards,
      householdMe,
      recurringData,
      riskForecast,
      dataSharingConsents,
      challenges,
      pushConfig,
      passkeys,
      plaidStatus,
    ] =
      await Promise.all([
      api(`/api/bootstrap?month=${state.month}`),
      api(`/api/summary?month=${state.month}`),
      api(`/api/expenses?month=${state.month}`),
      api("/api/wishlist"),
      api("/api/subscriptions"),
      api("/api/splits"),
      api("/api/savings-goals"),
      api("/api/price-watch"),
      api("/api/impulse-guards"),
      api(`/api/households/me?month=${state.month}`).catch(() => ({ household: null })),
      api("/api/plaid/recurring?days=30").catch(() => ({ streams: [] })),
      api("/api/risk/overdraft-forecast?days=7").catch(() => null),
      api("/api/data-sharing/consents").catch(() => []),
      api("/api/challenges"),
      api("/api/push/config").catch(() => ({ enabled: false })),
      api("/api/passkey/credentials").catch(() => []),
      api("/api/plaid/status").catch(() => ({
        enabled: false,
        refreshEnabled: false,
        linkedItems: 0,
        recurringOutflowStreams: 0,
        lastSyncedAt: null,
      })),
      ]);

    state.summary = summary;
    state.categories = boot.categories || [];
    state.expenses = expenses;
    state.wishlist = wishlist;
    state.subscriptions = subscriptions;
    state.splits = splits;
    state.recurringDueSoon = recurringData?.streams?.filter((x) => x.direction === "outflow").slice(0, 20) || [];
    state.riskForecast = riskForecast || null;
    state.savingsGoals = savingsGoals;
    state.priceWatchItems = priceWatchItems;
    state.impulseGuards = impulseGuards;
    state.household = householdMe?.household || null;
    state.dataSharingConsents = dataSharingConsents || [];
    state.challenges = challenges;
    state.pushConfig = pushConfig;
    state.passkeyCredentials = passkeys;
    state.plaidStatus = plaidStatus;
    state.challengeReminders = summary.challengeReminders || boot.challengeReminders || [];
  }

  renderCategories();
  renderSummary();
  renderExpenses();
  renderWishlist();
  renderSubscriptions();
  renderSplits();
  renderSavingsGoals();
  renderPriceWatch();
  renderImpulseGuards();
  renderHousehold();
  renderDataSharingConsents();
  renderChallenges();
  renderPushControls();
  renderPasskeys();
  renderPlaidStatus();
  await Promise.all([refreshCommunityData(), refreshAdminAiConfig()]);
}

function handleTabs() {
  els.tabs.addEventListener("click", (event) => {
    const btn = event.target.closest(".tab");
    if (!btn) return;
    setActiveTab(btn.dataset.tab);
  });
}

function bindVoiceRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    els.startVoiceBtn.disabled = true;
    els.startVoiceBtn.textContent = "当前浏览器不支持";
    return;
  }

  const recognizer = new SpeechRecognition();
  recognizer.lang = "zh-CN";
  recognizer.interimResults = false;
  recognizer.maxAlternatives = 1;

  els.startVoiceBtn.addEventListener("click", () => {
    recognizer.start();
    showToast("开始语音，请说出消费内容");
  });

  recognizer.onresult = (event) => {
    els.voiceTextInput.value = event.results?.[0]?.[0]?.transcript || "";
    showToast("语音识别完成");
  };
}

function bindPwaInstall() {
  const ua = navigator.userAgent || "";
  const isIos = /iphone|ipad|ipod/i.test(ua);
  const isNativeShell = Boolean(window.Capacitor && (window.Capacitor.isNativePlatform?.() ?? true));
  const isInStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;

  if (isNativeShell) {
    els.installHint.textContent = "当前正在原生 App 中运行，可直接从手机图标进入。";
    els.installPwaBtn.style.display = "none";
  } else if (isInStandalone) {
    els.installHint.textContent = "你正在以桌面图标模式运行。";
  } else if (isIos) {
    els.installHint.textContent = "iPhone/iPad 请在 Safari 点击“分享”，再点“添加到主屏幕”。";
  } else {
    els.installHint.textContent = "可安装到手机桌面，一键从图标进入。";
  }

  if (isNativeShell) return;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    state.deferredInstallPrompt = event;
    els.installPwaBtn.style.display = "inline-block";
  });

  els.installPwaBtn.addEventListener("click", async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    els.installPwaBtn.style.display = "none";
    els.installHint.textContent = "安装完成后，可直接从手机桌面图标打开。";
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch((error) => {
        console.error("SW register failed", error);
      });
    });
  }
}

async function registerAndLogin(payload, endpoint) {
  const response = await api(endpoint, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  setToken(response.token);
  state.user = response.user;
  setAuthStatus();
  await refreshData();
  if (Number(state.user?.is_admin || 0) === 1) {
    setActiveTab("mine");
  }
  showToast("登录成功");
}

function bindForms() {
  els.registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = Object.fromEntries(new FormData(form).entries());
    payload.formStartedAt = state.registerFormStartedAt;
    payload.website = "";
    const challenge = state.registerChallenge || {};
    if (challenge.enabled !== false && challenge.challengeToken) {
      payload.challengeToken = challenge.challengeToken;
    }
    try {
      await registerAndLogin(payload, "/api/auth/register");
      form.reset();
      await refreshRegisterChallenge();
    } catch (error) {
      await refreshRegisterChallenge();
      showToast(String(error?.message || "注册失败"));
    }
  });

  els.loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    await registerAndLogin(payload, "/api/auth/login");
    event.currentTarget.reset();
  });

  els.logoutBtn.addEventListener("click", () => {
    setToken("");
    state.user = null;
    state.recurringDueSoon = [];
    state.riskForecast = null;
    state.savingsGoals = [];
    state.priceWatchItems = [];
    state.impulseGuards = [];
    state.household = null;
    state.dataSharingConsents = [];
    state.passkeyCredentials = [];
    state.pushConfig = null;
    state.plaidStatus = null;
    state.communityTerms = null;
    state.communityPosts = [];
    state.adminModStats = null;
    state.adminReports = [];
    state.adminRiskPosts = [];
    state.adminAlerts = [];
    state.adminActions = [];
    state.adminAuthEvents = [];
    state.adminJobRuns = [];
    state.adminUsers = [];
    state.adminPaging = createDefaultAdminPaging();
    state.adminAiConfig = null;
    state.adminAiConfigTestStatus = "未测试";
    state.registerChallenge = null;
    state.registerFormStartedAt = Date.now();
    setAuthStatus();
    renderSummary();
    renderDataSharingConsents();
    renderSavingsGoals();
    renderPriceWatch();
    renderImpulseGuards();
    renderHousehold();
    renderPasskeys();
    renderPlaidStatus();
    renderCommunityTerms();
    renderCommunityPosts();
    renderAdminModeration();
    renderAdminAiConfig();
    refreshRegisterChallenge().catch(() => {});
    showToast("已退出登录");
  });

  els.enablePushBtn?.addEventListener("click", async () => {
    await enablePushNotifications();
  });

  els.expenseForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    payload.amount = Number(payload.amount);
    payload.categoryId = Number(payload.categoryId);
    payload.expenseDate = payload.expenseDate || new Date().toISOString().slice(0, 10);
    await api("/api/expenses", { method: "POST", body: JSON.stringify(payload) });
    event.currentTarget.reset();
    els.expenseForm.elements.expenseDate.value = new Date().toISOString().slice(0, 10);
    await refreshData();
    showToast("消费记录已保存");
  });

  els.voiceForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = els.voiceTextInput.value.trim();
    if (!text) {
      showToast("请先输入或语音识别文本");
      return;
    }
    await api("/api/voice/parse", {
      method: "POST",
      body: JSON.stringify({ text, save: true }),
    });
    els.voiceForm.reset();
    await refreshData();
    showToast("语音记账完成");
  });

  els.ocrForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("save", "true");
    await api("/api/ocr/expense", { method: "POST", body: form });
    event.currentTarget.reset();
    await refreshData();
    showToast("OCR 识别并入账成功");
  });

  els.budgetForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    payload.month = state.month;
    for (const key of Object.keys(payload)) {
      if (key !== "month" && payload[key] !== "") payload[key] = Number(payload[key]);
      if (payload[key] === "") delete payload[key];
    }
    await api("/api/budget", { method: "POST", body: JSON.stringify(payload) });
    await refreshData();
    showToast("预算已更新");
  });

  els.aiBuyForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    payload.price = Number(payload.price);
    payload.isNeed = payload.isNeed === "true";
    const result = await api("/api/ai/advice", {
      method: "POST",
      body: JSON.stringify({ scenario: "buy_decision", month: state.month, data: payload }),
    });
    renderAi(result);
  });

  document.querySelectorAll("[data-ai]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const scenario = btn.dataset.ai;
      const result = await api("/api/ai/advice", {
        method: "POST",
        body: JSON.stringify({ scenario, month: state.month, data: {} }),
      });
      renderAi(result);
    });
  });

  els.registerPasskeyBtn?.addEventListener("click", async () => {
    await registerPasskeyForCurrentUser();
  });

  els.passkeyLoginBtn?.addEventListener("click", async () => {
    await signInWithPasskey();
  });

  els.refreshPlaidStatusBtn?.addEventListener("click", async () => {
    await refreshPlaidStatus();
    showToast("银行同步状态已刷新");
  });

  els.exportPrivacyBtn?.addEventListener("click", async () => {
    await exportPrivacyData();
  });

  els.deleteAccountForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    await deleteMyAccount(event.currentTarget);
  });

  els.wishlistForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    payload.price = Number(payload.price);
    payload.isNeed = payload.isNeed === "true";
    await api("/api/wishlist", { method: "POST", body: JSON.stringify(payload) });
    event.currentTarget.reset();
    state.wishlist = await api("/api/wishlist");
    renderWishlist();
    showToast("已加入冷静清单");
  });

  els.subscriptionForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    payload.amount = Number(payload.amount);
    payload.billingDay = Number(payload.billingDay);
    payload.cycle = "monthly";
    await api("/api/subscriptions", { method: "POST", body: JSON.stringify(payload) });
    event.currentTarget.reset();
    state.subscriptions = await api("/api/subscriptions");
    renderSubscriptions();
    await refreshData();
    showToast("订阅已添加");
  });

  els.splitForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    const members = String(payload.members)
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .map((name) => ({ name }));
    if (members.length < 2) {
      showToast("至少输入两个参与人");
      return;
    }
    await api("/api/splits", {
      method: "POST",
      body: JSON.stringify({
        title: payload.title,
        totalAmount: Number(payload.totalAmount),
        splitMode: "equal",
        members,
      }),
    });
    event.currentTarget.reset();
    state.splits = await api("/api/splits");
    renderSplits();
    showToast("分账已生成");
  });

  els.challengeForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    payload.targetValue = Number(payload.targetValue);
    await api("/api/challenges", { method: "POST", body: JSON.stringify(payload) });
    event.currentTarget.reset();
    state.challenges = await api("/api/challenges");
    renderChallenges();
    showToast("挑战已创建");
  });

  els.savingsGoalForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    payload.targetAmount = Number(payload.targetAmount);
    payload.currentAmount = payload.currentAmount ? Number(payload.currentAmount) : 0;
    if (!payload.targetDate) delete payload.targetDate;
    await api("/api/savings-goals", { method: "POST", body: JSON.stringify(payload) });
    event.currentTarget.reset();
    state.savingsGoals = await api("/api/savings-goals");
    renderSavingsGoals();
    showToast("储蓄目标已创建");
  });

  els.priceWatchForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    payload.targetPrice = Number(payload.targetPrice);
    if (payload.currentPrice) payload.currentPrice = Number(payload.currentPrice);
    else delete payload.currentPrice;
    await api("/api/price-watch", { method: "POST", body: JSON.stringify(payload) });
    event.currentTarget.reset();
    state.priceWatchItems = await api("/api/price-watch");
    renderPriceWatch();
    showToast("已加入价格观察");
  });

  els.impulseGuardForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    payload.price = Number(payload.price);
    payload.threshold = Number(payload.threshold);
    payload.coolingHours = payload.coolingHours ? Number(payload.coolingHours) : 24;
    await api("/api/impulse-guards", { method: "POST", body: JSON.stringify(payload) });
    event.currentTarget.reset();
    state.impulseGuards = await api("/api/impulse-guards");
    renderImpulseGuards();
    showToast("冲动守卫已添加");
  });

  els.householdCreateForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    await api("/api/households", { method: "POST", body: JSON.stringify(payload) });
    event.currentTarget.reset();
    const response = await api(`/api/households/me?month=${state.month}`);
    state.household = response.household || null;
    renderHousehold();
    showToast("家庭已创建");
  });

  els.householdJoinForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    await api("/api/households/join", { method: "POST", body: JSON.stringify(payload) });
    event.currentTarget.reset();
    const response = await api(`/api/households/me?month=${state.month}`);
    state.household = response.household || null;
    renderHousehold();
    showToast("已加入家庭");
  });

  els.refreshHouseholdInviteBtn?.addEventListener("click", async () => {
    await api("/api/households/refresh-invite", { method: "POST", body: JSON.stringify({}) });
    const response = await api(`/api/households/me?month=${state.month}`);
    state.household = response.household || null;
    renderHousehold();
    showToast("邀请码已刷新");
  });

  els.leaveHouseholdBtn?.addEventListener("click", async () => {
    await api("/api/households/leave", { method: "POST", body: JSON.stringify({}) });
    state.household = null;
    renderHousehold();
    showToast("已退出家庭");
  });

  els.dataSharingForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    const scopes = String(payload.scopes || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    if (scopes.length === 0) {
      showToast("请至少填写一个授权范围");
      return;
    }
    await api("/api/data-sharing/consents", {
      method: "POST",
      body: JSON.stringify({
        providerName: payload.providerName,
        purpose: payload.purpose || "",
        scopes,
        expiresAt: payload.expiresAt || undefined,
      }),
    });
    event.currentTarget.reset();
    state.dataSharingConsents = await api("/api/data-sharing/consents");
    renderDataSharingConsents();
    showToast("数据授权已添加");
  });

  els.communityRefreshBtn?.addEventListener("click", async () => {
    await refreshCommunityData();
    showToast("社区已刷新");
  });

  els.communityAcceptTermsBtn?.addEventListener("click", async () => {
    await api("/api/community/terms/accept", {
      method: "POST",
      body: JSON.stringify({ accepted: true }),
    });
    await refreshCommunityData();
    showToast("已同意社区规范");
  });

  els.communityPostForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    await api("/api/community/posts", {
      method: "POST",
      body: JSON.stringify({
        title: String(payload.title || "").trim(),
        content: String(payload.content || "").trim(),
      }),
    });
    event.currentTarget.reset();
    await refreshCommunityData();
    showToast("帖子已发布");
  });

  els.adminModRefreshBtn?.addEventListener("click", async () => {
    await refreshCommunityData();
    showToast("审核数据已刷新");
  });

  els.adminModerationFilterForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    state.adminFilters.reportStatus = String(payload.reportStatus || "open");
    state.adminFilters.postRisk = String(payload.postRisk || "high");
    state.adminFilters.postStatus = String(payload.postStatus || "all");
    state.adminFilters.alertStatus = String(payload.alertStatus || "open");
    state.adminFilters.logFrom = String(payload.logFrom || "").trim();
    state.adminFilters.logTo = String(payload.logTo || "").trim();
    await refreshCommunityData();
    showToast("筛选条件已应用");
  });

  els.adminUserFilterForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    state.adminFilters.userQ = String(payload.q || "").trim();
    state.adminFilters.userRole = String(payload.role || "all");
    state.adminFilters.userSuspended = String(payload.suspended || "all");
    await refreshCommunityData();
    showToast("用户筛选已应用");
  });

  els.adminBulkReportForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    const ids = parseIdCsv(payload.ids);
    if (ids.length === 0) {
      showToast("请先输入至少一个举报ID");
      return;
    }
    const result = await api("/api/admin/mod/reports/bulk-action", {
      method: "POST",
      body: JSON.stringify({
        ids,
        action: String(payload.action || "dismiss"),
        dryRun: payload.dryRun === "on",
      }),
    });
    if (result.dryRun) {
      const p = result.preview || {};
      showToast(`dry-run: willUpdate=${p.willUpdateReports || 0}, notFound=${p.notFound || 0}`);
      return;
    }
    await refreshCommunityData();
    showToast(`批量举报处理完成：updated=${result.updated || 0}`);
  });

  els.adminBulkPostForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    const ids = parseIdCsv(payload.ids);
    if (ids.length === 0) {
      showToast("请先输入至少一个帖子ID");
      return;
    }
    const result = await api("/api/admin/mod/posts/bulk-action", {
      method: "POST",
      body: JSON.stringify({
        ids,
        action: String(payload.action || "hide"),
        dryRun: payload.dryRun === "on",
      }),
    });
    if (result.dryRun) {
      const p = result.preview || {};
      showToast(`dry-run: willUpdate=${p.willUpdate || 0}, notFound=${p.notFound || 0}`);
      return;
    }
    await refreshCommunityData();
    showToast(`批量帖子处理完成：updated=${result.updated || 0}`);
  });

  els.adminBulkAlertForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    const ids = parseIdCsv(payload.ids);
    if (ids.length === 0) {
      showToast("请先输入至少一个告警ID");
      return;
    }
    const result = await api("/api/admin/mod/alerts/bulk-action", {
      method: "POST",
      body: JSON.stringify({
        ids,
        status: String(payload.status || "seen"),
        dryRun: payload.dryRun === "on",
      }),
    });
    if (result.dryRun) {
      const p = result.preview || {};
      showToast(`dry-run: willUpdate=${p.willUpdate || 0}, notFound=${p.notFound || 0}`);
      return;
    }
    await refreshCommunityData();
    showToast(`批量告警处理完成：updated=${result.updated || 0}`);
  });

  els.adminBulkUserForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    const ids = parseIdCsv(payload.ids);
    if (ids.length === 0) {
      showToast("请先输入至少一个用户ID");
      return;
    }
    const dryRun = payload.dryRun === "on";
    const confirmPassword = dryRun ? undefined : requestAdminConfirmPassword("批量用户操作");
    if (!dryRun && !confirmPassword) {
      showToast("已取消管理员二次确认");
      return;
    }
    const result = await api("/api/admin/mod/users/bulk-action", {
      method: "POST",
      body: JSON.stringify({
        ids,
        action: String(payload.action || "suspend"),
        dryRun,
        ...(confirmPassword ? { confirmPassword } : {}),
      }),
    });
    if (result.dryRun) {
      const p = result.preview || {};
      showToast(`dry-run: willUpdate=${p.willUpdate || 0}, skipped=${p.skippedSelf || 0}`);
      return;
    }
    await refreshCommunityData();
    showToast(`批量用户处理完成：updated=${result.updated || 0}`);
  });

  els.adminRunSubJobBtn?.addEventListener("click", async () => {
    await triggerAdminJob("subscription_reminder_daily", "订阅提醒任务");
  });
  els.adminRunChallengeJobBtn?.addEventListener("click", async () => {
    await triggerAdminJob("challenge_reminder_daily", "挑战提醒任务");
  });
  els.adminRunDigestJobBtn?.addEventListener("click", async () => {
    await triggerAdminJob("moderation_digest_hourly", "审核摘要任务");
  });
  els.adminRunDbJobBtn?.addEventListener("click", async () => {
    await triggerAdminJob("sqlite_maintenance_daily", "数据库维护任务");
  });

  els.adminLoadMoreReportsBtn?.addEventListener("click", async () => {
    const status = state.adminFilters.reportStatus || "open";
    await fetchAdminPagedList({
      endpoint: withAdminRange(`/api/admin/mod/reports?status=${encodeURIComponent(status)}`),
      listKey: "adminReports",
      pagingKey: "reports",
      append: true,
    });
    renderAdminModeration();
  });

  els.adminLoadMorePostsBtn?.addEventListener("click", async () => {
    const risk = state.adminFilters.postRisk || "high";
    const status = state.adminFilters.postStatus || "all";
    await fetchAdminPagedList({
      endpoint: withAdminRange(`/api/admin/mod/posts?risk=${encodeURIComponent(risk)}&status=${encodeURIComponent(status)}`),
      listKey: "adminRiskPosts",
      pagingKey: "posts",
      append: true,
    });
    renderAdminModeration();
  });

  els.adminLoadMoreUsersBtn?.addEventListener("click", async () => {
    const userQuery = new URLSearchParams({
      role: state.adminFilters.userRole || "all",
      suspended: state.adminFilters.userSuspended || "all",
      limit: String(state.adminPaging.users?.limit || 60),
    });
    const q = String(state.adminFilters.userQ || "").trim();
    if (q) userQuery.set("q", q);
    const rangeParams = buildAdminRangeParams();
    for (const [k, v] of rangeParams.entries()) {
      userQuery.set(k, v);
    }
    await fetchAdminPagedList({
      endpoint: `/api/admin/users?${userQuery.toString()}`,
      listKey: "adminUsers",
      pagingKey: "users",
      append: true,
    });
    renderAdminModeration();
  });

  els.adminLoadMoreAlertsBtn?.addEventListener("click", async () => {
    const status = state.adminFilters.alertStatus || "open";
    await fetchAdminPagedList({
      endpoint: withAdminRange(`/api/admin/mod/alerts?status=${encodeURIComponent(status)}`),
      listKey: "adminAlerts",
      pagingKey: "alerts",
      append: true,
    });
    renderAdminModeration();
  });

  els.adminLoadMoreActionsBtn?.addEventListener("click", async () => {
    await fetchAdminPagedList({
      endpoint: withAdminRange("/api/admin/mod/actions"),
      listKey: "adminActions",
      pagingKey: "actions",
      append: true,
    });
    renderAdminModeration();
  });

  els.adminLoadMoreAuthEventsBtn?.addEventListener("click", async () => {
    await fetchAdminPagedList({
      endpoint: withAdminRange("/api/admin/security/auth-events?type=all"),
      listKey: "adminAuthEvents",
      pagingKey: "authEvents",
      append: true,
    });
    renderAdminModeration();
  });

  els.adminLoadMoreJobRunsBtn?.addEventListener("click", async () => {
    await fetchAdminPagedList({
      endpoint: withAdminRange("/api/admin/jobs/runs"),
      listKey: "adminJobRuns",
      pagingKey: "jobRuns",
      append: true,
    });
    renderAdminModeration();
  });

  els.adminExportReportsBtn?.addEventListener("click", async () => {
    const status = state.adminFilters.reportStatus || "open";
    const endpoint = withAdminRange(`/api/admin/mod/reports?status=${encodeURIComponent(status)}&limit=1000&format=csv`);
    await downloadAdminCsv(endpoint, "admin_reports.csv");
    showToast("举报 CSV 已开始下载");
  });

  els.adminExportPostsBtn?.addEventListener("click", async () => {
    const risk = state.adminFilters.postRisk || "high";
    const status = state.adminFilters.postStatus || "all";
    const endpoint = withAdminRange(
      `/api/admin/mod/posts?risk=${encodeURIComponent(risk)}&status=${encodeURIComponent(status)}&limit=1000&format=csv`
    );
    await downloadAdminCsv(endpoint, "admin_posts.csv");
    showToast("帖子 CSV 已开始下载");
  });

  els.adminExportAlertsBtn?.addEventListener("click", async () => {
    const status = state.adminFilters.alertStatus || "open";
    const endpoint = withAdminRange(`/api/admin/mod/alerts?status=${encodeURIComponent(status)}&limit=1000&format=csv`);
    await downloadAdminCsv(endpoint, "admin_alerts.csv");
    showToast("告警 CSV 已开始下载");
  });

  els.adminExportActionsBtn?.addEventListener("click", async () => {
    const endpoint = withAdminRange("/api/admin/mod/actions?limit=1000&format=csv");
    await downloadAdminCsv(endpoint, "admin_actions.csv");
    showToast("动作日志 CSV 已开始下载");
  });

  els.adminExportAuthEventsBtn?.addEventListener("click", async () => {
    const endpoint = withAdminRange("/api/admin/security/auth-events?type=all&limit=1000&format=csv");
    await downloadAdminCsv(endpoint, "admin_auth_events.csv");
    showToast("登录事件 CSV 已开始下载");
  });

  els.adminExportJobRunsBtn?.addEventListener("click", async () => {
    const endpoint = withAdminRange("/api/admin/jobs/runs?limit=1000&format=csv");
    await downloadAdminCsv(endpoint, "admin_job_runs.csv");
    showToast("任务记录 CSV 已开始下载");
  });

  els.adminExportUsersBtn?.addEventListener("click", async () => {
    const params = new URLSearchParams({
      role: state.adminFilters.userRole || "all",
      suspended: state.adminFilters.userSuspended || "all",
      limit: "1000",
      format: "csv",
    });
    const q = String(state.adminFilters.userQ || "").trim();
    if (q) params.set("q", q);
    const rangeParams = buildAdminRangeParams();
    for (const [k, v] of rangeParams.entries()) {
      params.set(k, v);
    }
    await downloadAdminCsv(`/api/admin/users?${params.toString()}`, "admin_users.csv");
    showToast("用户 CSV 已开始下载");
  });

  els.adminAiConfigForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    const confirmPassword = requestAdminConfirmPassword("保存 AI 模型配置");
    if (!confirmPassword) {
      showToast("已取消管理员二次确认");
      return;
    }
    const body = {
      provider: String(payload.provider || "").trim(),
      baseUrl: String(payload.baseUrl || "").trim(),
      model: String(payload.model || "").trim(),
      apiKey: String(payload.apiKey || "").trim(),
      clearApiKey: payload.clearApiKey === "on",
      confirmPassword,
    };
    if (!body.provider) delete body.provider;
    if (!body.baseUrl) delete body.baseUrl;
    if (!body.model) delete body.model;
    if (!body.apiKey) delete body.apiKey;
    const updated = await api("/api/admin/ai/config", {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    state.adminAiConfig = updated;
    state.adminAiConfigTestStatus = "未测试";
    renderAdminAiConfig();
    event.currentTarget.elements.apiKey.value = "";
    event.currentTarget.elements.clearApiKey.checked = false;
    showToast("AI 配置已保存");
  });

  els.adminAiConfigTestBtn?.addEventListener("click", async () => {
    state.adminAiConfigTestStatus = "测试中...";
    renderAdminAiConfig();
    try {
      const result = await api("/api/admin/ai/config/test", {
        method: "POST",
        body: JSON.stringify({}),
      });
      if (result.ok) {
        state.adminAiConfigTestStatus = `连通成功（${result.latencyMs || 0}ms）`;
      } else {
        state.adminAiConfigTestStatus = `连通失败：${result.error || "unknown error"}`;
      }
    } catch (error) {
      state.adminAiConfigTestStatus = `连通失败：${String(error?.message || error || "request failed")}`;
    }
    renderAdminAiConfig();
  });

  els.challengeForm.elements.type.addEventListener("change", (event) => {
    const value = event.target.value;
    if (value === "no_takeout_days") {
      els.challengeForm.elements.title.value = "7 天不点外卖";
      els.challengeForm.elements.targetValue.value = 7;
    } else if (value === "milk_tea_budget") {
      els.challengeForm.elements.title.value = "本月奶茶预算控制";
      els.challengeForm.elements.targetValue.value = 120;
    } else {
      els.challengeForm.elements.title.value = "本周不冲动购物";
      els.challengeForm.elements.targetValue.value = 1;
    }
  });

  els.createChallengeTemplatesBtn.addEventListener("click", async () => {
    await api("/api/challenges/templates", { method: "POST", body: JSON.stringify({}) });
    await refreshData();
    showToast("已创建本周挑战");
  });

  els.refreshBtn.addEventListener("click", async () => {
    await refreshData();
    showToast("数据已刷新");
  });
}

async function restoreSession() {
  if (!state.token) return;
  try {
    state.user = await api("/api/auth/me");
  } catch (_error) {
    setToken("");
    state.user = null;
  }
}

async function main() {
  try {
    handleTabs();
    bindVoiceRecognition();
    bindPwaInstall();
    bindForms();
    await refreshRegisterChallenge();

    els.expenseForm.elements.expenseDate.value = new Date().toISOString().slice(0, 10);
    els.challengeForm.elements.targetValue.value = 7;
    els.challengeForm.elements.title.value = "7 天不点外卖";

    await restoreSession();
    setAuthStatus();

    if (state.token) {
      await refreshData();
      if (Number(state.user?.is_admin || 0) === 1) {
        setActiveTab("mine");
      }
    } else {
      renderPushControls();
      renderSummary();
      renderDataSharingConsents();
      renderSavingsGoals();
      renderPriceWatch();
      renderImpulseGuards();
      renderHousehold();
      renderPasskeys();
      renderPlaidStatus();
      renderCommunityTerms();
      renderCommunityPosts();
      renderAdminModeration();
      renderAdminAiConfig();
      renderAi({
        decision: "请先登录",
        analysis: ["登录后即可在网页版、PC 版、手机版使用完整功能。"],
      });
    }
  } catch (error) {
    console.error(error);
    showToast(error.message || "加载失败");
  }
}

main();

