async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function $(id) {
  return document.getElementById(id);
}

async function logout() {
  await api("/api/auth/logout", { method: "POST" });
  location.href = "/";
}

// ---------- PAGES ----------
async function handleSignupPage() {
  const form = $("signupForm");
  const msg = $("msg");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    msg.textContent = "";
    msg.className = "";

    const email = $("email").value.trim();
    const password = $("password").value;

    try {
      await api("/api/auth/signup", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
      location.href = "/dashboard.html";
    } catch (err) {
      msg.textContent = err.message;
      msg.className = "error";
    }
  });
}

async function handleLoginPage() {
  const form = $("loginForm");
  const msg = $("msg");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    msg.textContent = "";
    msg.className = "";

    const email = $("email").value.trim();
    const password = $("password").value;

    try {
      await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
      location.href = "/dashboard.html";
    } catch (err) {
      msg.textContent = err.message;
      msg.className = "error";
    }
  });
}

async function handleDashboardPage() {
  const meEl = $("me");
  const eventsEl = $("events");
  const createForm = $("createEventForm");
  const msg = $("msg");

  // who am I
  try {
    const me = await api("/api/me");
    meEl.textContent = `Logged in as ${me.user.email}`;
  } catch {
    location.href = "/login.html";
    return;
  }

  async function refresh() {
    eventsEl.innerHTML = "";
    const { events } = await api("/api/events");

    if (events.length === 0) {
      eventsEl.innerHTML = `<div class="card">No events yet. Create one! 🙃</div>`;
      return;
    }

    for (const ev of events) {
      const full = ev.signed_up_count >= ev.capacity;

      const div = document.createElement("div");
      div.className = "card";
      div.innerHTML = `
        <div style="display:flex; justify-content:space-between; gap:12px; align-items:flex-start;">
          <div>
            <div style="font-weight:700; font-size:18px;">
              ${escapeHtml(ev.title)}
              <span class="badge">${ev.signed_up_count}/${ev.capacity}</span>
              ${full ? `<span class="badge">FULL</span>` : ``}
            </div>
            <div class="small">Starts: ${escapeHtml(ev.starts_at)}</div>
          </div>
          <div>
            ${
              ev.i_am_signed_up
                ? `<button class="ghost" data-action="leave" data-id="${ev.id}">Leave</button>`
                : `<button class="primary" data-action="join" data-id="${ev.id}" ${full ? "disabled" : ""}>Join</button>`
            }
          </div>
        </div>
        <p>${escapeHtml(ev.description)}</p>
      `;
      eventsEl.appendChild(div);
    }
  }

  eventsEl.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;

    const id = btn.getAttribute("data-id");
    const action = btn.getAttribute("data-action");
    msg.textContent = "";
    msg.className = "";

    try {
      await api(`/api/events/${id}/${action}`, { method: "POST" });
      await refresh();
    } catch (err) {
      msg.textContent = err.message;
      msg.className = "error";
    }
  });

  createForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    msg.textContent = "";
    msg.className = "";

    const title = $("title").value.trim();
    const description = $("description").value.trim();
    const starts_at = $("starts_at").value.trim();
    const capacity = $("capacity").value.trim();

    try {
      await api("/api/events", {
        method: "POST",
        body: JSON.stringify({ title, description, starts_at, capacity })
      });
      createForm.reset();
      msg.textContent = "Event created!";
      msg.className = "success";
      await refresh();
    } catch (err) {
      msg.textContent = err.message;
      msg.className = "error";
    }
  });

  $("logoutBtn").addEventListener("click", logout);

  await refresh();
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// Router-lite
const page = document.body.getAttribute("data-page");
if (page === "signup") handleSignupPage();
if (page === "login") handleLoginPage();
if (page === "dashboard") handleDashboardPage();