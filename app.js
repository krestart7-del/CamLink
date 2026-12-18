// CamLink — LNCT Bhopal Student Portal, Individual Club Portals & Master Admin Governance
// Uses localStorage and an O(1) Map index for fast Enrollment No. lookups

const STORAGE_KEYS = {
  USERS: 'camlink_lnct_users_v3',
  CURRENT: 'camlink_lnct_current_v3',
  CLUBS: 'camlink_lnct_clubs_v3',
  EVENTS: 'camlink_lnct_events_v3',
  TIMETABLE: 'camlink_lnct_tt_v3'
};

const ADMIN_PIN = 'LNCT2026';
let isAdminAuthenticated = sessionStorage.getItem('camlink_admin_auth') === 'true';
let currentClubFilter = 'all';
let currentEventFilter = 'verified';
let activeClubPortalId = null;
let activeClubPortalTab = 'overview';

// Escape user input to prevent XSS
function sanitize(str) {
  const div = document.createElement('div');
  div.textContent = String(str || '');
  return div.innerHTML;
}

// Default starter club & event start at 0 members / 0 registrations
const DEFAULT_CLUBS = [
  {
    id: 'club-1',
    name: 'LNCT Innovation & Coding Club',
    category: 'Technical & Coding',
    description: 'Official student developer community for hackathons, DSA workshops, and open-source campus projects.',
    members: [],
    notices: [
      {
        id: 'not-1',
        text: 'Welcome to the LNCT Innovation & Coding Club portal! Join the club to participate in upcoming hackathons and coding sprints.',
        date: '17 Dec 2026',
        author: 'LNCT Admin'
      }
    ],
    verified: true,
    createdBy: 'ADMIN',
    createdByName: 'LNCT Admin'
  }
];

const DEFAULT_EVENTS = [
  {
    id: 'evt-1',
    clubId: 'club-1',
    title: 'LNCT Techfest & Project Expo 2026',
    club: 'LNCT Innovation & Coding Club',
    date: '22 Dec 2026, 10:00 AM',
    venue: 'LNCT Main Auditorium, Bhopal',
    description: 'Annual inter-departmental software and hardware mini-project showcase for LNCT students.',
    registeredUsers: [],
    verified: true,
    createdBy: 'ADMIN',
    createdByName: 'LNCT Admin'
  }
];

// O(1) Hash Map index keyed by normalized uppercase Enrollment Number
let userMap = new Map();

function loadUsersIntoMap() {
  const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.USERS) || '[]');
  userMap = new Map();
  raw.forEach(u => {
    if (u && u.enrollment) {
      userMap.set(u.enrollment.toUpperCase(), {
        ...u,
        canHostEvents: Boolean(u.canHostEvents)
      });
    }
  });
}

function saveUsersFromMap() {
  localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(Array.from(userMap.values())));
}

function getCurrentUser() {
  const session = JSON.parse(localStorage.getItem(STORAGE_KEYS.CURRENT) || 'null');
  if (!session || !session.enrollment) return null;
  return userMap.get(session.enrollment.toUpperCase()) || session;
}

function getClubs() {
  const stored = localStorage.getItem(STORAGE_KEYS.CLUBS);
  if (!stored) {
    localStorage.setItem(STORAGE_KEYS.CLUBS, JSON.stringify(DEFAULT_CLUBS));
    return [...DEFAULT_CLUBS];
  }
  const parsed = JSON.parse(stored);
  return parsed.map(c => ({
    ...c,
    members: Array.isArray(c.members) ? c.members : [],
    notices: Array.isArray(c.notices) ? c.notices : [],
    verified: c.verified !== false,
    createdBy: c.createdBy || 'ADMIN',
    createdByName: c.createdByName || 'LNCT Coordinator'
  }));
}

function saveClubs(clubs) {
  localStorage.setItem(STORAGE_KEYS.CLUBS, JSON.stringify(clubs));
}

function getEvents() {
  const stored = localStorage.getItem(STORAGE_KEYS.EVENTS);
  if (!stored) {
    localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify(DEFAULT_EVENTS));
    return [...DEFAULT_EVENTS];
  }
  const parsed = JSON.parse(stored);
  return parsed.map(ev => ({
    ...ev,
    clubId: ev.clubId || '',
    registeredUsers: Array.isArray(ev.registeredUsers) ? ev.registeredUsers : [],
    verified: ev.verified !== false,
    createdBy: ev.createdBy || 'ADMIN',
    createdByName: ev.createdByName || 'LNCT Coordinator'
  }));
}

function saveEvents(events) {
  localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify(events));
}

function getCampusFromEnrollment(enrollment) {
  const code = enrollment.toUpperCase();
  if (code.startsWith('0103')) return 'LNCT Main';
  if (code.startsWith('0157')) return 'LNCTS';
  if (code.startsWith('0176')) return 'LNCTE';
  return 'LNCT Bhopal';
}

function isValidLNCTEnrollment(enrollment) {
  return /^(0103|0157|0176)[A-Z0-9]{4,10}$/i.test(enrollment.trim());
}

// === AUTHENTICATION & REGISTRATION ===
function switchAuthTab(tab) {
  const loginForm = document.getElementById('login-form');
  const regForm = document.getElementById('register-form');
  const loginBtn = document.getElementById('tab-login-btn');
  const regBtn = document.getElementById('tab-register-btn');

  if (tab === 'login') {
    loginForm.classList.remove('hidden');
    regForm.classList.add('hidden');
    loginBtn.className = 'py-2 rounded-lg bg-white dark:bg-slate-900 shadow-sm text-brand-600 font-semibold';
    regBtn.className = 'py-2 rounded-lg text-slate-600 dark:text-slate-300';
  } else {
    loginForm.classList.add('hidden');
    regForm.classList.remove('hidden');
    regBtn.className = 'py-2 rounded-lg bg-white dark:bg-slate-900 shadow-sm text-brand-600 font-semibold';
    loginBtn.className = 'py-2 rounded-lg text-slate-600 dark:text-slate-300';
  }
}

function handleRegister(e) {
  e.preventDefault();
  const name = document.getElementById('reg-name').value.trim();
  const enrollment = document.getElementById('reg-enrollment').value.trim().toUpperCase();
  const branch = document.getElementById('reg-branch').value;
  const password = document.getElementById('reg-password').value;
  const errEl = document.getElementById('reg-error');

  if (!isValidLNCTEnrollment(enrollment)) {
    errEl.textContent = 'Invalid Enrollment No. Must start with LNCT code 0103, 0157, or 0176 (e.g., 0103CS231045).';
    errEl.classList.remove('hidden');
    return;
  }
  if (userMap.has(enrollment)) {
    errEl.textContent = 'This Enrollment Number is already registered. Please sign in.';
    errEl.classList.remove('hidden');
    return;
  }

  errEl.classList.add('hidden');
  const newUser = {
    enrollment,
    name,
    branch,
    campus: getCampusFromEnrollment(enrollment),
    password,
    canHostEvents: false
  };
  userMap.set(enrollment, newUser);
  saveUsersFromMap();
  localStorage.setItem(STORAGE_KEYS.CURRENT, JSON.stringify({ enrollment }));
  enterPortal();
}

function handleLogin(e) {
  e.preventDefault();
  const enrollment = document.getElementById('login-enrollment').value.trim().toUpperCase();
  const password = document.getElementById('login-password').value;
  const errEl = document.getElementById('login-error');

  const user = userMap.get(enrollment);
  if (!user || user.password !== password) {
    errEl.textContent = 'Enrollment Number not found or incorrect password.';
    errEl.classList.remove('hidden');
    return;
  }

  errEl.classList.add('hidden');
  localStorage.setItem(STORAGE_KEYS.CURRENT, JSON.stringify({ enrollment }));
  enterPortal();
}

function logoutUser() {
  localStorage.removeItem(STORAGE_KEYS.CURRENT);
  document.getElementById('app-shell').classList.add('hidden');
  document.getElementById('auth-modal').classList.remove('hidden');
}

function enterPortal() {
  const user = getCurrentUser();
  if (!user) return;

  document.getElementById('auth-modal').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');

  document.getElementById('sidebar-user-name').textContent = user.name;
  document.getElementById('sidebar-user-meta').textContent = `${user.enrollment} • ${user.campus || getCampusFromEnrollment(user.enrollment)} (${user.branch})`;
  document.getElementById('dash-welcome').textContent = `Welcome, ${user.name}!`;
  document.getElementById('dash-subtitle').textContent = `Enrollment: ${user.enrollment} | ${user.campus || getCampusFromEnrollment(user.enrollment)} — ${user.branch}`;

  refreshAllViews();
}

// === NAVIGATION & THEME ===
function switchView(viewName) {
  ['dashboard', 'clubs', 'events', 'timetable', 'admin'].forEach(v => {
    document.getElementById(`view-${v}`).classList.add('hidden');
    const btn = document.getElementById(`nav-${v}`);
    btn.classList.remove('active-nav');
    btn.classList.add('text-slate-600', 'dark:text-slate-300');
  });

  document.getElementById(`view-${viewName}`).classList.remove('hidden');
  const activeBtn = document.getElementById(`nav-${viewName}`);
  activeBtn.classList.add('active-nav');
  activeBtn.classList.remove('text-slate-600', 'dark:text-slate-300');

  if (viewName !== 'clubs') {
    activeClubPortalId = null;
  }

  refreshAllViews();
}

function toggleDarkMode() {
  document.documentElement.classList.toggle('dark');
}

function refreshAllViews() {
  renderDashboard();
  renderClubsSection();
  renderEvents();
  renderTimetable();
  renderAdminSection();
}

// === DASHBOARD (SELF-TRACKING OF CLUBS & EVENTS) ===
function renderDashboard() {
  const user = getCurrentUser();
  if (!user) return;

  const clubs = getClubs();
  const events = getEvents();
  const verifiedClubs = clubs.filter(c => c.verified);
  const myClubs = clubs.filter(c => c.members.includes(user.enrollment) || c.createdBy === user.enrollment);
  const verifiedEvents = events.filter(e => e.verified);
  const myEvents = verifiedEvents.filter(e => e.registeredUsers.includes(user.enrollment));
  const tt = JSON.parse(localStorage.getItem(STORAGE_KEYS.TIMETABLE) || '[]');

  document.getElementById('stat-my-clubs').textContent = myClubs.length;
  document.getElementById('stat-my-passes').textContent = myEvents.length;
  document.getElementById('stat-verified-clubs').textContent = verifiedClubs.length;
  document.getElementById('stat-tt-count').textContent = tt.length;

  const myClubsContainer = document.getElementById('my-clubs-list');
  if (myClubs.length === 0) {
    myClubsContainer.innerHTML = `<p class="text-xs text-slate-500 col-span-2 py-3">You have not joined any clubs yet. Open Clubs & Portals to join a verified LNCT club or open its workspace.</p>`;
  } else {
    myClubsContainer.innerHTML = myClubs.map(c => {
      const isLead = c.createdBy === user.enrollment;
      const roleLabel = isLead ? 'Club Admin / Lead' : 'Registered Member';
      return `
        <div class="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 flex items-center justify-between gap-3">
          <div>
            <span class="text-[10px] font-bold uppercase tracking-wider text-brand-600">${sanitize(roleLabel)}</span>
            <h4 class="font-bold text-sm mt-0.5">${sanitize(c.name)}</h4>
            <p class="text-xs text-slate-500">${sanitize(c.category)} • ${c.members.length} Members</p>
          </div>
          <button onclick="jumpToClubPortal('${c.id}')" class="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 shrink-0">
            Open Portal →
          </button>
        </div>
      `;
    }).join('');
  }

  const passContainer = document.getElementById('my-passes-list');
  if (myEvents.length === 0) {
    passContainer.innerHTML = `<p class="text-xs text-slate-500 col-span-2 py-3">No active event passes yet. Register for an event under Events & Programs to generate your pass.</p>`;
    return;
  }

  passContainer.innerHTML = myEvents.map(ev => `
    <div class="p-4 rounded-xl border border-brand-100 dark:border-slate-800 bg-brand-50/50 dark:bg-slate-800/60 flex items-center justify-between gap-3">
      <div>
        <span class="text-[10px] font-bold uppercase tracking-wider text-brand-600">PASS #${sanitize(ev.id.toUpperCase())}</span>
        <h4 class="font-bold text-sm mt-0.5">${sanitize(ev.title)}</h4>
        <p class="text-xs text-slate-500">${sanitize(ev.club)} • ${sanitize(ev.date)}</p>
      </div>
      <button onclick="toggleRegisterEvent('${ev.id}')" class="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 text-xs font-medium hover:bg-rose-50">
        Cancel
      </button>
    </div>
  `).join('');
}

function jumpToClubPortal(clubId) {
  switchView('clubs');
  openClubPortal(clubId);
}

// === CLUBS DIRECTORY & INDIVIDUAL CLUB PORTAL ===
function setClubFilter(filter) {
  currentClubFilter = filter;
  ['all', 'joined', 'managed'].forEach(f => {
    const btn = document.getElementById(`club-filter-${f}`);
    if (!btn) return;
    btn.className = f === filter
      ? 'px-3.5 py-1.5 rounded-full bg-brand-600 text-white'
      : 'px-3.5 py-1.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
  });
  renderClubsSection();
}

function renderClubsSection() {
  const dirWrapper = document.getElementById('clubs-directory-wrapper');
  const portalWrapper = document.getElementById('single-club-workspace');
  if (!dirWrapper || !portalWrapper) return;

  if (activeClubPortalId) {
    dirWrapper.classList.add('hidden');
    portalWrapper.classList.remove('hidden');
    renderSingleClubPortal();
    return;
  }

  dirWrapper.classList.remove('hidden');
  portalWrapper.classList.add('hidden');

  const user = getCurrentUser();
  const grid = document.getElementById('clubs-grid');
  if (!user || !grid) return;

  const clubs = getClubs();
  let filtered = [];
  if (currentClubFilter === 'joined') {
    filtered = clubs.filter(c => c.members.includes(user.enrollment));
  } else if (currentClubFilter === 'managed') {
    filtered = clubs.filter(c => c.createdBy === user.enrollment || isAdminAuthenticated);
  } else {
    filtered = clubs.filter(c => c.verified);
  }

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-xs text-slate-500">
      No clubs match this filter yet.
    </div>`;
    return;
  }

  grid.innerHTML = filtered.map(c => {
    const isMember = c.members.includes(user.enrollment);
    const canDelete = c.createdBy === user.enrollment || isAdminAuthenticated;
    const statusPill = c.verified
      ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">Verified</span>`
      : `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">Pending Verification</span>`;

    return `
      <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-sm">
        <div>
          <div class="flex items-center justify-between gap-2 mb-2">
            <span class="text-xs font-semibold text-brand-600 dark:text-indigo-400">${sanitize(c.category)}</span>
            <div class="flex items-center gap-1.5">
              ${statusPill}
              <span class="text-xs text-slate-400">${c.members.length} Members</span>
            </div>
          </div>
          <h3 class="text-base font-bold">${sanitize(c.name)}</h3>
          <p class="text-xs text-slate-500 mt-1">${sanitize(c.description)}</p>
          <p class="text-[11px] text-slate-400 mt-2">Club Admin: ${sanitize(c.createdByName)} (${sanitize(c.createdBy)})</p>
        </div>

        <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          ${c.verified ? `
            <button onclick="toggleJoinClub('${c.id}')" class="px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
              isMember
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border border-brand-600 text-brand-600 hover:bg-brand-50'
            }">
              ${isMember ? 'Joined ✓' : 'Join Club'}
            </button>
          ` : ''}

          <button onclick="openClubPortal('${c.id}')" class="flex-1 py-2 px-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold">
            Open Club Portal →
          </button>

          ${canDelete ? `
            <button onclick="deleteClubById('${c.id}')" class="px-3 py-2 rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 text-xs font-semibold hover:bg-rose-100">
              Delete
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function toggleJoinClub(clubId) {
  const user = getCurrentUser();
  if (!user) return;

  const clubs = getClubs();
  const club = clubs.find(c => c.id === clubId);
  if (!club || !club.verified) return;

  const idx = club.members.indexOf(user.enrollment);
  if (idx > -1) {
    club.members.splice(idx, 1);
  } else {
    club.members.push(user.enrollment);
  }

  saveClubs(clubs);
  refreshAllViews();
}

function toggleJoinActiveClub() {
  if (activeClubPortalId) {
    toggleJoinClub(activeClubPortalId);
  }
}

function openClubPortal(clubId) {
  activeClubPortalId = clubId;
  activeClubPortalTab = 'overview';
  renderClubsSection();
}

function closeClubPortal() {
  activeClubPortalId = null;
  renderClubsSection();
}

function switchClubPortalTab(tab) {
  activeClubPortalTab = tab;
  ['overview', 'members', 'manage'].forEach(t => {
    const el = document.getElementById(`cp-tab-${t}`);
    const btn = document.getElementById(`cp-btn-${t}`);
    if (el) el.classList.toggle('hidden', t !== tab);
    if (btn) {
      btn.className = t === tab
        ? 'px-3.5 py-2 rounded-xl bg-brand-600 text-white'
        : 'px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
    }
  });
}

function renderSingleClubPortal() {
  const user = getCurrentUser();
  const club = getClubs().find(c => c.id === activeClubPortalId);
  if (!user || !club) {
    closeClubPortal();
    return;
  }

  const isClubAdmin = club.createdBy === user.enrollment;
  const hasOversight = isClubAdmin || isAdminAuthenticated;
  const isMember = club.members.includes(user.enrollment);

  document.getElementById('cp-category').textContent = club.category;
  document.getElementById('cp-title').textContent = club.name;
  document.getElementById('cp-desc').textContent = club.description;
  document.getElementById('cp-meta').textContent = `Club Admin: ${club.createdByName} (${club.createdBy}) • ${club.members.length} Registered Members`;
  document.getElementById('cp-member-tab-count').textContent = club.members.length;

  const verifiedPill = document.getElementById('cp-verified-pill');
  verifiedPill.textContent = club.verified ? 'Verified Club' : 'Pending Master Admin Verification';
  verifiedPill.className = club.verified
    ? 'px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700'
    : 'px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800';

  const oversightBadge = document.getElementById('cp-oversight-badge');
  oversightBadge.classList.toggle('hidden', !isAdminAuthenticated);

  const joinBtn = document.getElementById('cp-join-btn');
  if (!club.verified) {
    joinBtn.classList.add('hidden');
  } else {
    joinBtn.classList.remove('hidden');
    joinBtn.textContent = isMember ? 'Joined Club ✓ (Leave)' : 'Join This Club';
    joinBtn.className = isMember
      ? 'px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700'
      : 'px-4 py-2.5 rounded-xl bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700';
  }

  switchClubPortalTab(activeClubPortalTab);

  // 1. Notices inside Club Portal
  const noticesEl = document.getElementById('cp-notices-list');
  if (club.notices.length === 0) {
    noticesEl.innerHTML = `<p class="text-xs text-slate-500">No announcements posted in this club portal yet.</p>`;
  } else {
    noticesEl.innerHTML = club.notices.map(n => `
      <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800">
        <p class="text-xs text-slate-800 dark:text-slate-100">${sanitize(n.text)}</p>
        <p class="text-[11px] text-slate-400 mt-1.5">Posted by ${sanitize(n.author)} • ${sanitize(n.date)}</p>
      </div>
    `).join('');
  }

  // 2. Programs & Events linked to this Club
  const clubEventsEl = document.getElementById('cp-events-list');
  const relatedEvents = getEvents().filter(ev =>
    (ev.clubId === club.id || ev.club.toLowerCase() === club.name.toLowerCase()) &&
    (ev.verified || hasOversight)
  );
  if (relatedEvents.length === 0) {
    clubEventsEl.innerHTML = `<p class="text-xs text-slate-500">No programs or events scheduled under this club yet.</p>`;
  } else {
    clubEventsEl.innerHTML = relatedEvents.map(ev => {
      const reg = ev.registeredUsers.includes(user.enrollment);
      return `
        <div class="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h4 class="text-xs font-bold">${sanitize(ev.title)}</h4>
            <p class="text-[11px] text-slate-500">${sanitize(ev.date)} • ${sanitize(ev.venue)}</p>
          </div>
          ${ev.verified ? `
            <button onclick="toggleRegisterEvent('${ev.id}')" class="px-3 py-1.5 rounded-lg text-xs font-semibold ${
              reg ? 'bg-emerald-100 text-emerald-700' : 'bg-brand-600 text-white'
            }">
              ${reg ? 'Registered ✓' : 'Register'}
            </button>
          ` : `<span class="text-[11px] text-amber-600 font-semibold">Pending</span>`}
        </div>
      `;
    }).join('');
  }

  // 3. Registered Members Roster (Full visibility for Club Admin & Master Admin)
  const membersContent = document.getElementById('cp-members-content');
  if (!hasOversight) {
    membersContent.innerHTML = `
      <div class="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
        Privacy Protected: Full member roster and enrollment IDs are visible only to the Club Admin (<strong>${sanitize(club.createdByName)}</strong>) and the LNCT Master Admin. Your membership status: <strong>${isMember ? 'Active Member' : 'Not Joined'}</strong>.
      </div>
    `;
  } else if (club.members.length === 0) {
    membersContent.innerHTML = `<p class="text-xs text-slate-500">No students have joined this club yet (0 members).</p>`;
  } else {
    membersContent.innerHTML = `
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="border-b border-slate-200 dark:border-slate-800 uppercase text-slate-500">
              <th class="py-2.5 px-3">Enrollment No.</th>
              <th class="py-2.5 px-3">Student Name</th>
              <th class="py-2.5 px-3">Campus / Branch</th>
              <th class="py-2.5 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            ${club.members.map(enr => {
              const memberObj = userMap.get(enr.toUpperCase()) || {
                enrollment: enr,
                name: 'LNCT Student',
                branch: 'N/A',
                campus: getCampusFromEnrollment(enr)
              };
              return `
                <tr>
                  <td class="py-2.5 px-3 font-mono font-semibold">${sanitize(memberObj.enrollment)}</td>
                  <td class="py-2.5 px-3 font-medium">${sanitize(memberObj.name)}</td>
                  <td class="py-2.5 px-3 text-slate-500">${sanitize(memberObj.campus)} • ${sanitize(memberObj.branch)}</td>
                  <td class="py-2.5 px-3 text-right">
                    <button onclick="removeClubMember('${club.id}', '${sanitize(memberObj.enrollment)}')" class="px-2.5 py-1 rounded bg-rose-50 text-rose-600 hover:bg-rose-100 font-semibold">
                      Remove
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // 4. Club Admin Workspace Controls
  const manageContent = document.getElementById('cp-manage-content');
  if (!hasOversight) {
    manageContent.innerHTML = `
      <p class="text-xs text-slate-500">Restricted Workspace: Only the Club Admin (${sanitize(club.createdByName)}) or Master Admin can post club announcements or host programs from this club portal.</p>
    `;
  } else {
    manageContent.innerHTML = `
      <div class="space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 class="text-base font-bold">Club Admin & Master Oversight Workspace</h3>
            <p class="text-xs text-slate-500">Post official notices to members or launch an event under <strong>${sanitize(club.name)}</strong>.</p>
          </div>
          <button onclick="openHostEventForClub('${club.id}')" class="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700">
            + Host Program for This Club
          </button>
        </div>

        <form onsubmit="handlePostClubNotice(event)" class="space-y-3">
          <label class="block text-xs font-semibold uppercase text-slate-500">Post Announcement to Club Portal</label>
          <textarea id="cp-new-notice-text" rows="2" required placeholder="Write meeting schedule, hackathon update, or notice for registered members..."
            class="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"></textarea>
          <button type="submit" class="px-4 py-2 rounded-xl bg-slate-900 dark:bg-brand-600 text-white text-xs font-semibold">
            Publish Notice
          </button>
        </form>
      </div>
    `;
  }
}

function handlePostClubNotice(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user || !activeClubPortalId) return;

  const clubs = getClubs();
  const club = clubs.find(c => c.id === activeClubPortalId);
  if (!club) return;

  const text = document.getElementById('cp-new-notice-text').value.trim();
  if (!text) return;

  club.notices.unshift({
    id: 'not-' + Date.now().toString().slice(-5),
    text,
    date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    author: isAdminAuthenticated ? `${user.name} (Master Admin)` : user.name
  });

  saveClubs(clubs);
  e.target.reset();
  refreshAllViews();
}

function removeClubMember(clubId, enrollment) {
  const clubs = getClubs();
  const club = clubs.find(c => c.id === clubId);
  if (!club) return;

  club.members = club.members.filter(m => m !== enrollment);
  saveClubs(clubs);
  refreshAllViews();
}

function openRegisterClubModalGuarded() {
  if (!canAccessEventHostPortal()) {
    const pin = prompt('Restricted Portal: Only Admin or Admin-Approved Club Leads can register a new club.\nEnter Master Admin PIN (LNCT2026) to unlock:');
    if (pin !== ADMIN_PIN) {
      alert('Access Denied: Ask the LNCT Master Admin to enable your Host Toggle in Admin Registry.');
      return;
    }
    isAdminAuthenticated = true;
    sessionStorage.setItem('camlink_admin_auth', 'true');
  }
  document.getElementById('register-club-modal').classList.remove('hidden');
}

function closeRegisterClubModal() {
  document.getElementById('register-club-modal').classList.add('hidden');
}

function handleRegisterClub(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) return;

  const clubs = getClubs();
  const newClub = {
    id: 'club-' + Date.now().toString().slice(-5),
    name: document.getElementById('club-reg-name').value.trim(),
    category: document.getElementById('club-reg-category').value,
    description: document.getElementById('club-reg-desc').value.trim(),
    members: [user.enrollment],
    notices: [
      {
        id: 'not-' + Date.now().toString().slice(-4),
        text: 'Club portal initialized! Welcome to our official CamLink workspace.',
        date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        author: user.name
      }
    ],
    verified: isAdminAuthenticated ? true : false,
    createdBy: user.enrollment,
    createdByName: user.name
  };

  clubs.unshift(newClub);
  saveClubs(clubs);
  e.target.reset();
  closeRegisterClubModal();

  if (!newClub.verified) {
    setClubFilter('managed');
    alert('Club registered! It is visible under "Clubs I Created / Manage" and queued for Master Admin verification.');
  }
  refreshAllViews();
}

function deleteClubById(clubId) {
  const user = getCurrentUser();
  const clubs = getClubs();
  const target = clubs.find(c => c.id === clubId);
  if (!target) return;

  const isOwner = user && target.createdBy === user.enrollment;
  if (!isOwner && !isAdminAuthenticated) {
    alert('Only the Club Creator or Master Admin can delete this club.');
    return;
  }

  if (!confirm(`Delete club "${target.name}" and its portal permanently?`)) return;

  saveClubs(clubs.filter(c => c.id !== clubId));
  if (activeClubPortalId === clubId) activeClubPortalId = null;
  refreshAllViews();
}

// === EVENTS & PROGRAMS SECTION ===
function setEventFilter(filter) {
  currentEventFilter = filter;
  ['verified', 'registered', 'mine'].forEach(f => {
    const btn = document.getElementById(`evt-filter-${f}`);
    if (!btn) return;
    btn.className = f === filter
      ? 'px-3.5 py-1.5 rounded-full bg-brand-600 text-white'
      : 'px-3.5 py-1.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
  });
  renderEvents();
}

function renderEvents() {
  const user = getCurrentUser();
  const grid = document.getElementById('events-grid');
  if (!user || !grid) return;

  const events = getEvents();
  let filtered = [];
  if (currentEventFilter === 'mine') {
    filtered = events.filter(ev => ev.createdBy === user.enrollment);
  } else if (currentEventFilter === 'registered') {
    filtered = events.filter(ev => ev.verified && ev.registeredUsers.includes(user.enrollment));
  } else {
    filtered = events.filter(ev => ev.verified);
  }

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-xs text-slate-500">
      No events or programs found in this category.
    </div>`;
    return;
  }

  grid.innerHTML = filtered.map(ev => {
    const isRegistered = ev.registeredUsers.includes(user.enrollment);
    const canDelete = ev.createdBy === user.enrollment || isAdminAuthenticated;
    const statusPill = ev.verified
      ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">Verified</span>`
      : `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">Pending Admin Review</span>`;

    return `
      <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-sm">
        <div>
          <div class="flex items-center justify-between gap-2 mb-2">
            <span class="text-xs font-semibold text-brand-600 dark:text-indigo-400">${sanitize(ev.club)}</span>
            <div class="flex items-center gap-1.5">
              ${statusPill}
              <span class="text-xs text-slate-400">${ev.registeredUsers.length} Registered</span>
            </div>
          </div>
          <h3 class="text-base font-bold">${sanitize(ev.title)}</h3>
          <p class="text-xs text-slate-500 mt-1">${sanitize(ev.description)}</p>
          <div class="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 space-y-1">
            <p><strong>When:</strong> ${sanitize(ev.date)}</p>
            <p><strong>Venue:</strong> ${sanitize(ev.venue)}</p>
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 pt-2">
          ${ev.verified ? `
            <button onclick="toggleRegisterEvent('${ev.id}')" class="flex-1 py-2 px-3 rounded-xl text-xs font-semibold transition ${
              isRegistered
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'bg-brand-600 hover:bg-brand-700 text-white'
            }">
              ${isRegistered ? 'Registered (Pass Active)' : 'Register & Get Pass'}
            </button>
          ` : `<span class="text-xs text-amber-600 font-medium">Awaiting Master Admin verification</span>`}

          ${canDelete ? `
            <button onclick="deleteEventById('${ev.id}')" class="px-3 py-2 rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300 hover:bg-rose-100 text-xs font-semibold">
              Delete
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function toggleRegisterEvent(eventId) {
  const user = getCurrentUser();
  if (!user) return;

  const events = getEvents();
  const ev = events.find(item => item.id === eventId);
  if (!ev || !ev.verified) return;

  const idx = ev.registeredUsers.indexOf(user.enrollment);
  if (idx > -1) {
    ev.registeredUsers.splice(idx, 1);
  } else {
    ev.registeredUsers.push(user.enrollment);
  }

  saveEvents(events);
  refreshAllViews();
}

function deleteEventById(eventId) {
  const user = getCurrentUser();
  const events = getEvents();
  const target = events.find(e => e.id === eventId);
  if (!target) return;

  const isOwner = user && target.createdBy === user.enrollment;
  if (!isOwner && !isAdminAuthenticated) {
    alert('Only the event creator or an LNCT Master Admin can delete this event.');
    return;
  }

  if (!confirm(`Delete "${target.title}" permanently?`)) return;

  saveEvents(events.filter(e => e.id !== eventId));
  refreshAllViews();
}

// === HOST EVENT GUARD & CLUB-LINKED HOSTING ===
function canAccessEventHostPortal() {
  if (isAdminAuthenticated) return true;
  const user = getCurrentUser();
  return Boolean(user && user.canHostEvents === true);
}

function openHostEventPortalGuarded() {
  if (!canAccessEventHostPortal()) {
    const pin = prompt('Restricted Portal: Only Admin or Admin-Approved Club Leads can host events.\nEnter Master Admin PIN (LNCT2026) to unlock:');
    if (pin !== ADMIN_PIN) {
      alert('Access Denied: Ask the LNCT Master Admin to enable your Host Toggle in Admin Registry.');
      return;
    }
    isAdminAuthenticated = true;
    sessionStorage.setItem('camlink_admin_auth', 'true');
  }
  document.getElementById('host-club-id').value = '';
  document.getElementById('host-club').value = '';
  document.getElementById('host-event-modal').classList.remove('hidden');
}

function openHostEventForClub(clubId) {
  const club = getClubs().find(c => c.id === clubId);
  if (!club) return;
  document.getElementById('host-club-id').value = club.id;
  document.getElementById('host-club').value = club.name;
  document.getElementById('host-event-modal').classList.remove('hidden');
}

function closeHostModal() {
  document.getElementById('host-event-modal').classList.add('hidden');
}

function handleHostEvent(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) return;

  const events = getEvents();
  const newEvent = {
    id: 'evt-' + Date.now().toString().slice(-5),
    clubId: document.getElementById('host-club-id').value.trim(),
    club: document.getElementById('host-club').value.trim(),
    title: document.getElementById('host-title').value.trim(),
    date: document.getElementById('host-date').value.trim(),
    venue: document.getElementById('host-venue').value.trim(),
    description: document.getElementById('host-desc').value.trim(),
    registeredUsers: [],
    verified: isAdminAuthenticated ? true : false,
    createdBy: user.enrollment,
    createdByName: user.name
  };

  events.unshift(newEvent);
  saveEvents(events);
  e.target.reset();
  closeHostModal();

  if (!newEvent.verified) {
    alert('Event submitted! It is queued for Master Admin verification before public listing.');
  }
  refreshAllViews();
}

// === MASTER ADMIN GOVERNANCE, VERIFICATION & RECTIFICATION ===
function unlockAdminSession() {
  if (isAdminAuthenticated) return;
  const pin = prompt('Enter LNCT Master Admin PIN (LNCT2026):');
  if (pin !== ADMIN_PIN) {
    alert('Incorrect Admin PIN.');
    return;
  }
  isAdminAuthenticated = true;
  sessionStorage.setItem('camlink_admin_auth', 'true');
  refreshAllViews();
}

function requireAdminAuth() {
  if (isAdminAuthenticated) return true;
  unlockAdminSession();
  return isAdminAuthenticated;
}

function inspectClubAsMasterAdmin(clubId) {
  if (!requireAdminAuth()) return;
  jumpToClubPortal(clubId);
  switchClubPortalTab('members');
}

function verifyClub(clubId) {
  if (!requireAdminAuth()) return;
  const clubs = getClubs();
  const target = clubs.find(c => c.id === clubId);
  if (target) target.verified = true;
  saveClubs(clubs);
  refreshAllViews();
}

function openRectifyClubModal(clubId) {
  if (!requireAdminAuth()) return;
  const club = getClubs().find(c => c.id === clubId);
  if (!club) return;
  document.getElementById('rectify-club-id').value = club.id;
  document.getElementById('rectify-club-name').value = club.name;
  document.getElementById('rectify-club-category').value = club.category;
  document.getElementById('rectify-club-desc').value = club.description;
  document.getElementById('rectify-club-modal').classList.remove('hidden');
}

function closeRectifyClubModal() {
  document.getElementById('rectify-club-modal').classList.add('hidden');
}

function saveRectifiedClub() {
  if (!requireAdminAuth()) return;
  const id = document.getElementById('rectify-club-id').value;
  const clubs = getClubs();
  const club = clubs.find(c => c.id === id);
  if (club) {
    club.name = document.getElementById('rectify-club-name').value.trim();
    club.category = document.getElementById('rectify-club-category').value.trim();
    club.description = document.getElementById('rectify-club-desc').value.trim();
    club.verified = true;
    saveClubs(clubs);
  }
  closeRectifyClubModal();
  refreshAllViews();
}

function toggleStudentHostAccess(enrollment) {
  if (!requireAdminAuth()) return;
  const user = userMap.get(enrollment.toUpperCase());
  if (!user) return;
  user.canHostEvents = !user.canHostEvents;
  userMap.set(enrollment.toUpperCase(), user);
  saveUsersFromMap();
  refreshAllViews();
}

function verifyEvent(eventId) {
  if (!requireAdminAuth()) return;
  const events = getEvents();
  const target = events.find(e => e.id === eventId);
  if (target) target.verified = true;
  saveEvents(events);
  refreshAllViews();
}

function openRectifyModal(eventId) {
  if (!requireAdminAuth()) return;
  const ev = getEvents().find(e => e.id === eventId);
  if (!ev) return;
  document.getElementById('rectify-event-id').value = ev.id;
  document.getElementById('rectify-club').value = ev.club;
  document.getElementById('rectify-title').value = ev.title;
  document.getElementById('rectify-date').value = ev.date;
  document.getElementById('rectify-venue').value = ev.venue;
  document.getElementById('rectify-modal').classList.remove('hidden');
}

function closeRectifyModal() {
  document.getElementById('rectify-modal').classList.add('hidden');
}

function saveRectifiedEvent() {
  if (!requireAdminAuth()) return;
  const id = document.getElementById('rectify-event-id').value;
  const events = getEvents();
  const ev = events.find(e => e.id === id);
  if (ev) {
    ev.club = document.getElementById('rectify-club').value.trim();
    ev.title = document.getElementById('rectify-title').value.trim();
    ev.date = document.getElementById('rectify-date').value.trim();
    ev.venue = document.getElementById('rectify-venue').value.trim();
    ev.verified = true;
    saveEvents(events);
  }
  closeRectifyModal();
  refreshAllViews();
}

function renderAdminSection() {
  const authBadge = document.getElementById('admin-auth-badge');
  const unlockBtn = document.getElementById('admin-unlock-btn');
  if (authBadge && unlockBtn) {
    if (isAdminAuthenticated) {
      authBadge.textContent = 'Master Admin Unlocked';
      authBadge.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300';
      unlockBtn.textContent = 'Admin Verified';
    } else {
      authBadge.textContent = 'Locked (PIN Required)';
      authBadge.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
      unlockBtn.textContent = 'Unlock Admin (PIN)';
    }
  }

  // 1. Render Clubs Verification & Oversight Table
  const clubsTbody = document.getElementById('admin-clubs-tbody');
  const pendingClubsBadge = document.getElementById('pending-clubs-badge');
  if (clubsTbody) {
    const clubs = getClubs();
    const pendingClubs = clubs.filter(c => !c.verified).length;
    if (pendingClubsBadge) pendingClubsBadge.textContent = `${pendingClubs} Pending Review`;

    clubsTbody.innerHTML = clubs.map(c => {
      const statusBadge = c.verified
        ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">Verified</span>`
        : `<span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">Pending Check</span>`;

      return `
        <tr>
          <td class="py-3 px-3 font-semibold">${sanitize(c.name)}</td>
          <td class="py-3 px-3 text-xs text-slate-500">${sanitize(c.category)}</td>
          <td class="py-3 px-3 text-xs font-mono">${sanitize(c.createdByName)} (${sanitize(c.createdBy)})</td>
          <td class="py-3 px-3 text-xs font-semibold">${c.members.length}</td>
          <td class="py-3 px-3">${statusBadge}</td>
          <td class="py-3 px-3 text-right space-x-1 whitespace-nowrap">
            ${!c.verified ? `<button onclick="verifyClub('${c.id}')" class="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs hover:bg-emerald-700">Verify</button>` : ''}
            <button onclick="inspectClubAsMasterAdmin('${c.id}')" class="px-2.5 py-1 rounded bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-indigo-300 text-xs font-semibold">Inspect Portal</button>
            <button onclick="openRectifyClubModal('${c.id}')" class="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-xs font-medium">Rectify</button>
            <button onclick="deleteClubById('${c.id}')" class="px-2.5 py-1 rounded bg-rose-50 text-rose-600 dark:bg-rose-950/50 text-xs">Delete</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  // 2. Render Events Verification Queue
  const eventsTbody = document.getElementById('admin-events-tbody');
  const pendingBadge = document.getElementById('pending-events-badge');
  if (eventsTbody) {
    const events = getEvents();
    const pendingCount = events.filter(e => !e.verified).length;
    if (pendingBadge) pendingBadge.textContent = `${pendingCount} Pending Review`;

    eventsTbody.innerHTML = events.map(ev => {
      const statusBadge = ev.verified
        ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">Verified</span>`
        : `<span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">Pending Check</span>`;

      return `
        <tr>
          <td class="py-3 px-3 font-medium text-brand-600 dark:text-indigo-400">${sanitize(ev.club)}</td>
          <td class="py-3 px-3 font-semibold">${sanitize(ev.title)}</td>
          <td class="py-3 px-3 text-slate-500 text-xs">${sanitize(ev.date)} • ${sanitize(ev.venue)}</td>
          <td class="py-3 px-3 text-xs font-mono">${sanitize(ev.createdByName)} (${sanitize(ev.createdBy)})</td>
          <td class="py-3 px-3">${statusBadge}</td>
          <td class="py-3 px-3 text-right space-x-1 whitespace-nowrap">
            ${!ev.verified ? `<button onclick="verifyEvent('${ev.id}')" class="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs hover:bg-emerald-700">Verify</button>` : ''}
            <button onclick="openRectifyModal('${ev.id}')" class="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-xs font-medium hover:bg-slate-200">Rectify</button>
            <button onclick="deleteEventById('${ev.id}')" class="px-2.5 py-1 rounded bg-rose-50 text-rose-600 dark:bg-rose-950/50 text-xs hover:bg-rose-100">Delete</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  // 3. Render Registered Students Table with Host Toggle
  const usersTbody = document.getElementById('admin-users-tbody');
  const countEl = document.getElementById('admin-user-count');
  if (usersTbody) {
    const users = Array.from(userMap.values());
    if (countEl) countEl.textContent = users.length;

    usersTbody.innerHTML = users.map(u => `
      <tr>
        <td class="py-2.5 px-3 font-mono text-xs font-semibold">${sanitize(u.enrollment)}</td>
        <td class="py-2.5 px-3 font-medium">${sanitize(u.name)}</td>
        <td class="py-2.5 px-3 text-xs text-slate-500">${sanitize(u.campus || getCampusFromEnrollment(u.enrollment))} • ${sanitize(u.branch)}</td>
        <td class="py-2.5 px-3 font-mono text-xs text-slate-500">${sanitize(u.password)}</td>
        <td class="py-2.5 px-3">
          <button onclick="toggleStudentHostAccess('${sanitize(u.enrollment)}')"
            class="px-2.5 py-1 rounded-full text-xs font-semibold transition ${
              u.canHostEvents
                ? 'bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-indigo-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
            }">
            ${u.canHostEvents ? 'Host Enabled' : 'Enable Host'}
          </button>
        </td>
      </tr>
    `).join('');
  }
}

// === TIMETABLE UPLOAD & FILTER ===
function downloadSampleTimetableCSV() {
  const csv = [
    'Day,Time,Subject,Faculty,Room',
    'Monday,10:00 AM - 11:00 AM,Data Structures & Algorithms,Prof. R. K. Sharma,LH-204',
    'Monday,11:00 AM - 12:00 PM,Operating Systems,Dr. S. Verma,LH-204',
    'Tuesday,10:00 AM - 11:00 AM,Database Management Systems,Prof. A. Tiwari,CS-Lab 2',
    'Wednesday,01:30 PM - 02:30 PM,Computer Networks,Prof. N. Jain,LH-204',
    'Thursday,11:00 AM - 12:00 PM,Software Engineering,Dr. P. Mishra,LH-205',
    'Friday,10:00 AM - 11:00 AM,Web Development Lab,Prof. R. K. Sharma,CS-Lab 1'
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'LNCT_Timetable_Sample.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function handleTimetableUpload(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (evt) {
    const text = evt.target.result;
    let parsed = [];

    if (file.name.endsWith('.json')) {
      parsed = JSON.parse(text);
    } else {
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      for (let i = 1; i < lines.length; i++) {
        const [day, time, subject, faculty, room] = lines[i]
          .split(',')
          .map(s => (s || '').trim().replace(/^"|"$/g, ''));
        if (day && subject) {
          parsed.push({
            day,
            time: time || 'TBA',
            subject,
            faculty: faculty || 'Faculty',
            room: room || 'Campus'
          });
        }
      }
    }

    localStorage.setItem(STORAGE_KEYS.TIMETABLE, JSON.stringify(parsed));
    e.target.value = '';
    refreshAllViews();
  };
  reader.readAsText(file);
}

function renderTimetable() {
  const container = document.getElementById('tt-container');
  const controls = document.getElementById('tt-controls');
  const facultySelect = document.getElementById('tt-faculty-filter');
  if (!container) return;

  const tt = JSON.parse(localStorage.getItem(STORAGE_KEYS.TIMETABLE) || '[]');
  if (tt.length === 0) {
    controls.classList.add('hidden');
    container.innerHTML = `<p class="text-xs text-slate-500">Timetable locked. Upload your section's CSV or JSON file above (or download the Sample CSV to test) to view weekly lectures.</p>`;
    return;
  }

  controls.classList.remove('hidden');
  const currentFac = facultySelect.value;
  const faculties = Array.from(new Set(tt.map(item => item.faculty)));
  facultySelect.innerHTML = `<option value="ALL">All Faculty Members</option>` +
    faculties.map(f => `<option value="${sanitize(f)}" ${f === currentFac ? 'selected' : ''}>${sanitize(f)}</option>`).join('');

  const dayFilter = document.getElementById('tt-day-filter').value;
  const facFilter = facultySelect.value;

  const filtered = tt.filter(slot =>
    (dayFilter === 'ALL' || slot.day.toLowerCase() === dayFilter.toLowerCase()) &&
    (facFilter === 'ALL' || slot.faculty === facFilter)
  );

  container.innerHTML = `
    <div class="overflow-x-auto">
      <table class="w-full text-left border-collapse text-sm">
        <thead>
          <tr class="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
            <th class="py-2.5 px-3">Day</th>
            <th class="py-2.5 px-3">Time</th>
            <th class="py-2.5 px-3">Subject</th>
            <th class="py-2.5 px-3">Faculty</th>
            <th class="py-2.5 px-3">Room</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
          ${filtered.map(s => `
            <tr>
              <td class="py-2.5 px-3 font-semibold text-brand-600">${sanitize(s.day)}</td>
              <td class="py-2.5 px-3 text-xs text-slate-500">${sanitize(s.time)}</td>
              <td class="py-2.5 px-3 font-medium">${sanitize(s.subject)}</td>
              <td class="py-2.5 px-3 text-xs">${sanitize(s.faculty)}</td>
              <td class="py-2.5 px-3 text-xs font-mono">${sanitize(s.room)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// === BULK CSV STUDENT IMPORT & RESET ===
function handleBulkCSVImport(e) {
  if (!requireAdminAuth()) return;
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (evt) {
    const lines = evt.target.result.split(/\r?\n/).filter(l => l.trim());
    let imported = 0;
    for (let i = 1; i < lines.length; i++) {
      const [enrollment, name, branch, password] = lines[i]
        .split(',')
        .map(s => (s || '').trim().replace(/^"|"$/g, ''));
      if (enrollment && name && isValidLNCTEnrollment(enrollment)) {
        const code = enrollment.toUpperCase();
        userMap.set(code, {
          enrollment: code,
          name,
          branch: branch || 'CSE',
          campus: getCampusFromEnrollment(code),
          password: password || 'lnct123',
          canHostEvents: false
        });
        imported++;
      }
    }
    saveUsersFromMap();
    e.target.value = '';
    refreshAllViews();
    alert(`Imported ${imported} LNCT student records into the O(1) Map registry.`);
  };
  reader.readAsText(file);
}

function resetAllPortalData() {
  if (!requireAdminAuth()) return;
  if (!confirm('Reset all registered students, clubs, events, and uploaded timetables back to 0?')) return;

  localStorage.removeItem(STORAGE_KEYS.USERS);
  localStorage.removeItem(STORAGE_KEYS.CURRENT);
  localStorage.removeItem(STORAGE_KEYS.CLUBS);
  localStorage.removeItem(STORAGE_KEYS.EVENTS);
  localStorage.removeItem(STORAGE_KEYS.TIMETABLE);
  location.reload();
}

// === SELF-SERVICE PASSWORD CHANGE ===
function openPasswordModal() {
  document.getElementById('pass-msg').classList.add('hidden');
  document.getElementById('password-modal').classList.remove('hidden');
}

function closePasswordModal() {
  document.getElementById('password-modal').classList.add('hidden');
}

function handleChangePassword(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) return;

  const oldPass = document.getElementById('old-pass').value;
  const newPass = document.getElementById('new-pass').value;
  const msgEl = document.getElementById('pass-msg');

  if (user.password !== oldPass) {
    msgEl.textContent = 'Current password is incorrect.';
    msgEl.className = 'text-xs font-medium text-rose-600';
    msgEl.classList.remove('hidden');
    return;
  }

  user.password = newPass;
  userMap.set(user.enrollment.toUpperCase(), user);
  saveUsersFromMap();

  msgEl.textContent = 'Password updated successfully!';
  msgEl.className = 'text-xs font-medium text-emerald-600';
  msgEl.classList.remove('hidden');
  e.target.reset();
  refreshAllViews();
}

// === INITIALIZE APP ===
document.addEventListener('DOMContentLoaded', () => {
  loadUsersIntoMap();
  if (!localStorage.getItem(STORAGE_KEYS.CLUBS)) {
    saveClubs(DEFAULT_CLUBS);
  }
  if (!localStorage.getItem(STORAGE_KEYS.EVENTS)) {
    saveEvents(DEFAULT_EVENTS);
  }
  const current = getCurrentUser();
  if (current && userMap.has(current.enrollment.toUpperCase())) {
    enterPortal();
  }
});