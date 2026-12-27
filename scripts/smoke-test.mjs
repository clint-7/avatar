#!/usr/bin/env node
/**
 * HTTP smoke test for a running AVATAR server.
 *
 *   npm run dev   (or npm run build && npm start)   # terminal 1
 *   npm run smoke                                    # terminal 2
 *
 * Env:
 *   SMOKE_BASE_URL   default http://localhost:3000
 *
 * Works against the local demo seed (it signs in with the seeded reviewer and
 * admin accounts and creates one throwaway member, achievement and benchmark
 * profile per run). Do not point it at a production instance you care about —
 * use a staging environment or local mode.
 */
const BASE = (process.env.SMOKE_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");

const results = [];
let failures = 0;
function check(name, ok, detail = "") {
  results.push({ name, ok: Boolean(ok), detail });
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? `  — ${detail}` : ""}`);
}

class Session {
  constructor(label) {
    this.label = label;
    this.cookies = new Map();
  }
  cookieHeader() {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  async request(path, { method = "GET", json, form, redirect = "manual", headers = {} } = {}) {
    const h = { ...headers };
    const cookie = this.cookieHeader();
    if (cookie) h.cookie = cookie;
    let body;
    if (json !== undefined) {
      h["content-type"] = "application/json";
      body = JSON.stringify(json);
    } else if (form !== undefined) {
      body = form;
    }
    const res = await fetch(`${BASE}${path}`, { method, headers: h, body, redirect });
    const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    for (const raw of setCookies) {
      const [pair] = raw.split(";");
      const idx = pair.indexOf("=");
      if (idx > 0) {
        const name = pair.slice(0, idx).trim();
        const value = pair.slice(idx + 1).trim();
        if (value === "") this.cookies.delete(name);
        else this.cookies.set(name, value);
      }
    }
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      /* not JSON (HTML page) */
    }
    return { res, status: res.status, text, data, location: res.headers.get("location") || "" };
  }
  get(path, opts) {
    return this.request(path, opts);
  }
  post(path, json, opts = {}) {
    return this.request(path, { method: "POST", json, ...opts });
  }
  patch(path, json, opts = {}) {
    return this.request(path, { method: "PATCH", json, ...opts });
  }
}

function isRedirect(r) {
  return [301, 302, 303, 307, 308].includes(r.status);
}

const stamp = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
const newUsername = `smoke_${stamp}`.slice(0, 20);
const newEmail = `smoke_${stamp}@example.com`;
const newPassword = "SmokeTest!2026x";
const achievementTitle = `Smoke test achievement ${stamp}`;

const MEMBER_PAGES = [
  "/dashboard",
  "/feed",
  "/achievements",
  "/achievements/new",
  "/skills",
  "/missions",
  "/leaderboard",
  "/leaderboard/category",
  "/discover",
  "/compare",
  "/notifications",
  "/settings",
];

const ADMIN_PAGES = [
  "/admin",
  "/admin/users",
  "/admin/economy",
  "/admin/taxonomy",
  "/admin/figures",
  "/admin/figures#claims",
  "/admin/moderation",
  "/admin/audit",
];

async function main() {
  const anon = new Session("anon");
  const member = new Session("member");
  const reviewer = new Session("reviewer");
  const admin = new Session("admin");
  const moderator = new Session("moderator");
  const bystander = new Session("bystander");

  // ------------------------------------------------------------------ public
  console.log("\n— Public pages (anonymous)");
  const landing = await anon.get("/");
  check("GET / → 200", landing.status === 200, `status ${landing.status}`);
  check("landing contains brand", /AVATAR/i.test(landing.text));

  for (const [path, needle] of [
    ["/people", "people"],
    ["/people/elon-musk", "Elon"],
    ["/search?q=design", "Search"],
    ["/@alex_rivera", "Alex"],
    ["/login", "Sign in"],
    ["/register", "Create"],
    ["/forgot-password", "Reset"],
  ]) {
    const r = await anon.get(path);
    check(`GET ${path} → 200`, r.status === 200, `status ${r.status}`);
    check(`GET ${path} renders content`, r.text.length > 500 && r.text.toLowerCase().includes(needle.toLowerCase()));
  }
  const missingProfile = await anon.get("/@definitely_not_a_real_user_xyz");
  check("unknown profile → 404", missingProfile.status === 404, `status ${missingProfile.status}`);

  const anonDash = await anon.get("/dashboard");
  check("anonymous /dashboard redirects to /login", isRedirect(anonDash) && anonDash.location.includes("/login"), `${anonDash.status} ${anonDash.location}`);
  const anonReviews = await anon.get("/reviews");
  check("anonymous /reviews redirects to /login", isRedirect(anonReviews) && anonReviews.location.includes("/login"), `${anonReviews.status} ${anonReviews.location}`);
  const anonApi = await anon.get("/api/notifications");
  check("anonymous API /api/notifications is rejected (401/403)", [401, 403].includes(anonApi.status), `status ${anonApi.status}`);

  // ------------------------------------------------------------------ auth
  console.log("\n— Registration, onboarding & session");
  const badLogin = await member.post("/api/auth/login", { email: "demo@avatar.demo", password: "wrong-password" });
  check("login with wrong password is rejected", badLogin.status >= 400 && badLogin.status < 500 && Boolean(badLogin.data?.error?.code), `status ${badLogin.status}`);

  const reg = await member.post("/api/auth/register", {
    email: newEmail,
    password: newPassword,
    displayName: "Smoke Tester",
    acceptTerms: true,
  });
  check("POST /api/auth/register → 201", reg.status === 201, `status ${reg.status} ${reg.text.slice(0, 200)}`);
  check("register routes new member to onboarding", reg.data?.next === "/onboarding", JSON.stringify(reg.data));

  const meBefore = await member.get("/api/auth/me");
  check("registered member starts with 0 XP at Level 1", meBefore.data?.user && meBefore.data.user.totalXp === 0 && meBefore.data.user.verifiedXp === 0 && meBefore.data.user.level === 1, JSON.stringify(meBefore.data?.user && { totalXp: meBefore.data.user.totalXp, level: meBefore.data.user.level }));
  check("new member has not completed onboarding", meBefore.data?.user?.onboardingCompleted === false);

  const dashBefore = await member.get("/dashboard");
  check("un-onboarded member is redirected away from /dashboard", isRedirect(dashBefore) && dashBefore.location.includes("/onboarding"), `${dashBefore.status} ${dashBefore.location}`);

  const taken = await member.get("/api/username-available?username=alex_rivera");
  check("a taken username is reported unavailable", taken.status === 200 && taken.data?.available === false, JSON.stringify(taken.data));
  const free = await member.get(`/api/username-available?username=${newUsername}`);
  check("the new username is reported available", free.status === 200 && free.data?.available === true, JSON.stringify(free.data));

  const onb = await member.post("/api/onboarding", {
    username: newUsername,
    displayName: "Smoke Tester",
    bio: "Throwaway account created by scripts/smoke-test.mjs to exercise the full journey.",
    countryCode: "IN",
    region: "Smoke Region",
    avatarUrl: "preset:violet",
    skillIds: [],
    interests: [],
  });
  check("POST /api/onboarding → 200", onb.status === 200 && onb.data?.ok === true, `status ${onb.status} ${onb.text.slice(0, 200)}`);

  const meAfter = await member.get("/api/auth/me");
  check("member is onboarded with the chosen username", meAfter.data?.user?.username === newUsername && meAfter.data?.user?.onboardingCompleted === true);

  for (const path of MEMBER_PAGES) {
    const r = await member.get(path);
    check(`member GET ${path} → 200`, r.status === 200, `status ${r.status} ${isRedirect(r) ? r.location : ""}`);
  }
  const memberReviews = await member.get("/reviews");
  check("member cannot open /reviews", isRedirect(memberReviews) && memberReviews.location.includes("/dashboard"), `${memberReviews.status} ${memberReviews.location}`);
  const memberAdmin = await member.get("/admin");
  check("member cannot open /admin", isRedirect(memberAdmin) && memberAdmin.location.includes("/dashboard"), `${memberAdmin.status} ${memberAdmin.location}`);

  // ------------------------------------------------------------------ submission
  console.log("\n— Achievement submission, private evidence & review");
  const created = await member.post("/api/achievements", {
    title: achievementTitle,
    categoryId: "education",
    achievementTypeId: "edu-professional-certification",
    description:
      "I completed a rigorous professional certification programme with weekly assessments, a documented capstone project and an external examiner interview.",
    completionDate: "2026-02-10",
    skillIds: ["programming"],
    isProject: true,
    links: [{ url: "https://example.com/smoke-portfolio", label: "Portfolio" }],
  });
  check("POST /api/achievements → 201", created.status === 201 && Boolean(created.data?.id), `status ${created.status} ${created.text.slice(0, 200)}`);
  const achievementId = created.data?.id;
  if (!achievementId) throw new Error("cannot continue smoke test without an achievement id");

  const dup = await member.post("/api/achievements", {
    title: achievementTitle,
    categoryId: "education",
    achievementTypeId: "edu-professional-certification",
    description:
      "A duplicate submission with the same title and category should be blocked by the active fingerprint index before it creates another pending entry.",
    completionDate: "2026-02-10",
    skillIds: [],
    links: [],
  });
  check("duplicate active submission is rejected (409)", dup.status === 409 && dup.data?.error?.code === "DUPLICATE_ACHIEVEMENT", `status ${dup.status}`);

  // Valid PDF upload
  const pdf = new TextEncoder().encode("%PDF-1.4\nSmoke test evidence document\n1 0 obj\n<<>>\nendobj\n%%EOF\n");
  const goodForm = new FormData();
  goodForm.append("file", new Blob([pdf], { type: "application/pdf" }), "smoke-proof.pdf");
  const up = await member.request(`/api/achievements/${achievementId}/evidence`, { method: "POST", form: goodForm });
  check("valid PDF evidence upload → 201", up.status === 201 && Boolean(up.data?.evidence?.id), `status ${up.status} ${up.text.slice(0, 200)}`);
  const evidenceId = up.data?.evidence?.id;

  // Disguised executable renamed .pdf must be rejected by magic bytes
  const badForm = new FormData();
  badForm.append("file", new Blob([new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00, 0xff, 0xff])], { type: "application/pdf" }), "not-really-a.pdf");
  const badUp = await member.request(`/api/achievements/${achievementId}/evidence`, { method: "POST", form: badForm });
  check("disguised executable evidence is rejected (422)", badUp.status === 422 && badUp.data?.error?.code === "INVALID_EVIDENCE_FILE", `status ${badUp.status} ${badUp.text.slice(0, 120)}`);

  const ownerPending = await member.get(`/achievements/${achievementId}`);
  check("owner can open pending achievement page", ownerPending.status === 200, `status ${ownerPending.status}`);
  const anonPending = await anon.get(`/achievements/${achievementId}`);
  check("anonymous cannot view an unapproved achievement (404)", anonPending.status === 404, `status ${anonPending.status}`);
  const anonProfilePending = await anon.get(`/@${newUsername}`);
  check("pending achievement is not shown on the public profile", anonProfilePending.status === 200 && !anonProfilePending.text.includes(achievementTitle));

  // Reviewer signs in and approves
  const revLogin = await reviewer.post("/api/auth/login", { email: "reviewer@avatar.demo", password: "AvatarReview!2026" });
  check("seeded reviewer can sign in", revLogin.status === 200 && revLogin.data?.next === "/dashboard", `status ${revLogin.status} ${revLogin.text.slice(0, 160)}`);
  const reviewerReviews = await reviewer.get("/reviews");
  check("reviewer GET /reviews → 200", reviewerReviews.status === 200, `status ${reviewerReviews.status}`);
  const reviewerAdmin = await reviewer.get("/admin");
  check("reviewer cannot open /admin", isRedirect(reviewerAdmin) && reviewerAdmin.location.includes("/dashboard"), `${reviewerAdmin.status} ${reviewerAdmin.location}`);

  const start = await reviewer.post(`/api/reviews/${achievementId}/start`, {});
  check("reviewer starts review → under_review", start.status === 200 && start.data?.status === "under_review", `status ${start.status} ${start.text.slice(0, 160)}`);

  const lockedUpload = new FormData();
  lockedUpload.append("file", new Blob([pdf], { type: "application/pdf" }), "late.pdf");
  const locked = await member.request(`/api/achievements/${achievementId}/evidence`, { method: "POST", form: lockedUpload });
  check("evidence is locked while under review (409)", locked.status === 409, `status ${locked.status}`);

  const scores = { difficulty: 90, impact: 85, consistency: 80, originality: 75, evidence_quality: 85 };
  const decision = await reviewer.post(`/api/reviews/${achievementId}/decision`, { action: "approve", scores, notes: "Smoke test approval after checking the uploaded document." });
  const expectedXp = Math.round((250 * (0.25 * 90 + 0.25 * 85 + 0.15 * 80 + 0.2 * 75 + 0.15 * 85)) / 100); // 84.5 → 85% → 213 XP
  check("reviewer approval succeeds", decision.status === 200 && decision.data?.status === "approved", `status ${decision.status} ${decision.text.slice(0, 200)}`);
  check("approval awards the expected XP once", decision.data?.xpAwarded === expectedXp, `got ${decision.data?.xpAwarded}, expected ${expectedXp}`);

  const meApproved = await member.get("/api/auth/me");
  check("member totals reflect the verified award", meApproved.data?.user?.verifiedXp === expectedXp && meApproved.data?.user?.totalXp === expectedXp, JSON.stringify(meApproved.data?.user && { verifiedXp: meApproved.data.user.verifiedXp, totalXp: meApproved.data.user.totalXp }));
  check("member level updated from the approval", meApproved.data?.user?.level === 2, `level ${meApproved.data?.user?.level}`);

  const secondDecision = await reviewer.post(`/api/reviews/${achievementId}/decision`, { action: "approve", scores });
  check("second decision is refused and cannot double-award", secondDecision.status === 409, `status ${secondDecision.status}`);
  const meStill = await member.get("/api/auth/me");
  check("XP unchanged after refused second decision", meStill.data?.user?.verifiedXp === expectedXp);

  // Public visibility after approval
  const anonApproved = await anon.get(`/achievements/${achievementId}`);
  check("approved achievement is publicly viewable", anonApproved.status === 200 && anonApproved.text.includes(achievementTitle), `status ${anonApproved.status}`);
  const anonProfile = await anon.get(`/@${newUsername}`);
  check("approved achievement appears on the public profile", anonProfile.status === 200 && anonProfile.text.includes(achievementTitle));

  // Evidence access control
  const urlOwner = await member.get(`/api/achievements/${achievementId}/evidence/${evidenceId}/url`);
  check("owner can mint a signed evidence URL", urlOwner.status === 200 && typeof urlOwner.data?.url === "string", `status ${urlOwner.status} ${urlOwner.text.slice(0, 160)}`);
  if (urlOwner.data?.url) {
    const fileRes = await fetch(`${BASE}${urlOwner.data.url}`, { redirect: "manual" });
    const bytes = new Uint8Array(await fileRes.arrayBuffer());
    const head = new TextDecoder().decode(bytes.slice(0, 5));
    check("signed URL serves the private PDF bytes", fileRes.status === 200 && head === "%PDF-", `status ${fileRes.status} head ${JSON.stringify(head)}`);
    check("evidence response is non-sniffable and no-store", fileRes.headers.get("x-content-type-options") === "nosniff" && (fileRes.headers.get("cache-control") || "").includes("no-store"));
    const tampered = urlOwner.data.url.replace(/sig=[0-9a-f]+/, "sig=" + "0".repeat(64));
    const tamperedRes = await fetch(`${BASE}${tampered}`, { redirect: "manual" });
    check("tampered evidence signature is refused (403)", tamperedRes.status === 403, `status ${tamperedRes.status}`);
  }
  const urlReviewer = await reviewer.get(`/api/achievements/${achievementId}/evidence/${evidenceId}/url`);
  check("reviewer can mint a signed evidence URL", urlReviewer.status === 200, `status ${urlReviewer.status}`);

  // Bystander (demo member) cannot see evidence
  const demoLogin = await bystander.post("/api/auth/login", { email: "demo@avatar.demo", password: "AvatarDemo!2026" });
  check("seeded demo member can sign in", demoLogin.status === 200, `status ${demoLogin.status} ${demoLogin.text.slice(0, 160)}`);
  const urlBystander = await bystander.get(`/api/achievements/${achievementId}/evidence/${evidenceId}/url`);
  check("another member cannot access private evidence (404)", urlBystander.status === 404, `status ${urlBystander.status}`);
  const urlAnon = await anon.get(`/api/achievements/${achievementId}/evidence/${evidenceId}/url`);
  check("anonymous cannot access private evidence (401/403/404)", [401, 403, 404].includes(urlAnon.status), `status ${urlAnon.status}`);
  const anonView = await anon.get(`/achievements/${achievementId}`);
  check("public achievement page does not leak the evidence file name", !anonView.text.includes("smoke-proof.pdf"));

  // ------------------------------------------------------------------ social
  console.log("\n— Social interactions & leaderboard");
  const react = await bystander.post(`/api/achievements/${achievementId}/reactions`, { type: "respect" });
  check("another member can react to the approved achievement", react.status === 200 && react.data?.myReaction === "respect", `status ${react.status} ${react.text.slice(0, 160)}`);
  const comment = await bystander.post(`/api/achievements/${achievementId}/comments`, { body: "Congratulations on getting this verified — well deserved!" });
  check("another member can comment", comment.status === 201 || comment.status === 200, `status ${comment.status} ${comment.text.slice(0, 160)}`);
  const selfReact = await member.post(`/api/achievements/${achievementId}/reactions`, { type: "clap" });
  check("owner cannot react to their own achievement", selfReact.status === 422, `status ${selfReact.status}`);
  const follow = await bystander.post("/api/follow", { username: newUsername });
  check("another member can follow the new member", follow.status === 200 && follow.data?.following === true, `status ${follow.status} ${follow.text.slice(0, 160)}`);

  const lb = await anon.get("/api/leaderboards?scope=global&period=all&metric=verified&pageSize=100");
  const entry = lb.data?.entries?.find((e) => e.username === newUsername);
  check("new member appears on the verified global leaderboard with the awarded XP", lb.status === 200 && entry?.verifiedXp === expectedXp && entry?.metricXp === expectedXp, entry ? JSON.stringify(entry) : `not found in ${lb.data?.entries?.length ?? 0} entries`);
  const lbCountry = await anon.get("/api/leaderboards?scope=country&scopeKey=IN&period=all&metric=verified&pageSize=100");
  check("country leaderboard includes the new member", (lbCountry.data?.entries ?? []).some((e) => e.username === newUsername && e.countryCode === "IN"));
  const lbCategory = await anon.get("/api/leaderboards?scope=category&scopeKey=education&period=all&metric=verified&pageSize=100");
  check("category leaderboard includes the new member", (lbCategory.data?.entries ?? []).some((e) => e.username === newUsername));

  const notif = await member.get("/api/notifications");
  check("member received notifications for the decision and social activity", notif.status === 200 && (notif.data?.notifications?.length ?? notif.data?.items?.length ?? 0) > 0, `status ${notif.status} keys ${notif.data ? Object.keys(notif.data).join(",") : ""}`);

  const logout = await member.post("/api/auth/logout", {});
  check("logout succeeds", logout.status === 200);
  const afterLogout = await member.get("/dashboard");
  check("after logout /dashboard redirects to /login", isRedirect(afterLogout) && afterLogout.location.includes("/login"), `${afterLogout.status} ${afterLogout.location}`);

  // ------------------------------------------------------------------ staff
  console.log("\n— Staff console & admin mutations");
  const adminLogin = await admin.post("/api/auth/login", { email: "admin@avatar.demo", password: "AvatarAdmin!2026" });
  check("seeded admin can sign in", adminLogin.status === 200, `status ${adminLogin.status} ${adminLogin.text.slice(0, 160)}`);
  for (const path of ADMIN_PAGES) {
    const r = await admin.get(path);
    check(`admin GET ${path} → 200`, r.status === 200, `status ${r.status} ${isRedirect(r) ? r.location : ""}`);
  }
  const adminReviews = await admin.get("/reviews");
  check("admin GET /reviews → 200", adminReviews.status === 200, `status ${adminReviews.status}`);

  const figurePayload = {
    name: "Smoke Benchmark Figure",
    slug: `smoke-figure-${stamp}`.slice(0, 60),
    headline: "Throwaway benchmark profile created by the HTTP smoke test",
    category: "Testing",
    countryCode: "IN",
    bio: "A fictional benchmark profile created by scripts/smoke-test.mjs to prove that admins can create and edit sourced public-figure profiles at runtime.",
    avatarColor: "#7c3aed",
    isFeatured: false,
    skills: [{ name: "Verification", level: 12 }],
    milestones: [{ title: "First milestone", description: "A documented milestone used by the smoke test.", periodLabel: "2024", estimatedXp: 900 }],
    sources: [{ title: "Smoke test source", url: "https://example.com/smoke-source", publisher: "Example", publishedLabel: "2025" }],
  };
  const figCreate = await admin.post("/api/admin/public-figures", figurePayload);
  check("admin creates a benchmark profile", figCreate.status === 201 && Boolean(figCreate.data?.id), `status ${figCreate.status} ${figCreate.text.slice(0, 200)}`);
  const figureId = figCreate.data?.id;
  if (figureId) {
    const publicFigurePage = await anon.get(`/people/${figurePayload.slug}`);
    check("new benchmark profile renders publicly", publicFigurePage.status === 200 && publicFigurePage.text.includes("Smoke Benchmark Figure"), `status ${publicFigurePage.status}`);
    const figEdit = await admin.patch(`/api/admin/public-figures/${figureId}`, {
      ...figurePayload,
      headline: "Edited benchmark headline from the smoke test",
      milestones: [{ title: "Only milestone", description: "Edited milestone estimated XP for the smoke test.", periodLabel: "2025", estimatedXp: 1500 }],
    });
    check("admin edits the benchmark profile", figEdit.status === 200, `status ${figEdit.status} ${figEdit.text.slice(0, 200)}`);
    const editedPage = await anon.get(`/people/${figurePayload.slug}`);
    check("edited headline is reflected publicly", editedPage.status === 200 && editedPage.text.includes("Edited benchmark headline from the smoke test"), `status ${editedPage.status}`);
  }
  const nonAdminFigure = await reviewer.post("/api/admin/public-figures", figurePayload);
  check("reviewer cannot create benchmark profiles (403)", nonAdminFigure.status === 403, `status ${nonAdminFigure.status}`);

  const modLogin = await moderator.post("/api/auth/login", { email: "moderator@avatar.demo", password: "AvatarMod!2026" });
  check("seeded moderator can sign in", modLogin.status === 200, `status ${modLogin.status}`);
  const modQueue = await moderator.get("/admin/moderation");
  check("moderator GET /admin/moderation → 200", modQueue.status === 200, `status ${modQueue.status}`);
  const modAdmin = await moderator.get("/admin/users");
  check("moderator is redirected away from admin-only /admin/users", isRedirect(modAdmin) && modAdmin.location.includes("/admin/moderation"), `${modAdmin.status} ${modAdmin.location}`);
  const modReviews = await moderator.get("/reviews");
  check("moderator cannot open /reviews", isRedirect(modReviews) && modReviews.location.includes("/dashboard"), `${modReviews.status} ${modReviews.location}`);

  // ------------------------------------------------------------------ summary
  console.log(`\n${failures === 0 ? "SMOKE TEST PASSED" : "SMOKE TEST FAILED"}: ${results.length - failures}/${results.length} checks passed.`);
  const failed = results.filter((r) => !r.ok);
  if (failed.length) {
    console.log("\nFailed checks:");
    for (const f of failed) console.log(` - ${f.name}${f.detail ? ` (${f.detail})` : ""}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("\nSmoke test aborted:", error);
  process.exitCode = 1;
});
