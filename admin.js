import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import {
  getFirestore,
  collection,
  query,
  orderBy,
  onSnapshot,
  doc,
  updateDoc,
  deleteDoc,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyA2IElw69ToQOkJuXnEusj6t8g_etlM6Wg",
  authDomain: "saladbuahputri-3f98f.firebaseapp.com",
  projectId: "saladbuahputri-3f98f",
  storageBucket: "saladbuahputri-3f98f.firebasestorage.app",
  messagingSenderId: "874788251021",
  appId: "1:874788251021:web:717d9465d61272a78409c4",
  measurementId: "G-KMBHWG5TN6",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// DOM Elements
const loginSection = document.getElementById("loginSection");
const adminContent = document.getElementById("adminContent");
const loginForm = document.getElementById("loginForm");
const loginEmail = document.getElementById("loginEmail");
const loginPassword = document.getElementById("loginPassword");
const loginError = document.getElementById("loginError");
const logoutBtn = document.getElementById("logoutBtn");
const greetingText = document.getElementById("greetingText");
const lastUpdatedText = document.getElementById("lastUpdatedText");

const tableBody = document.getElementById("ordersTableBody");
const mobileCardList = document.getElementById("mobileCardList");
const loadingState = document.getElementById("loadingState");
const emptyState = document.getElementById("emptyState");
const statsContainer = document.getElementById("statsContainer");
const searchInput = document.getElementById("searchInput");
const filterBtns = document.querySelectorAll(".filter-btn");
const resultCount = document.getElementById("resultCount");
const detailModal = document.getElementById("detailModal");
const detailContent = document.getElementById("detailContent");
const closeDetailModal = document.getElementById("closeDetailModal");
const toastContainer = document.getElementById("toastContainer");

// Elemen Export
const exportStartDate = document.getElementById("exportStartDate");
const exportEndDate = document.getElementById("exportEndDate");
const exportExcelBtn = document.getElementById("exportExcelBtn");
const exportPdfBtn = document.getElementById("exportPdfBtn");

let ordersData = [];
let currentFilteredData = [];
let currentFilter = "semua";
let unsubscribeOrders = null;
let currentUser = null;

// Helpers
function formatRupiah(number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(number || 0);
}

function formatTanggal(timestamp) {
  if (!timestamp || !timestamp.toDate) return "—";
  const date = timestamp.toDate();
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function getStatusBadge(status) {
  const map = {
    "Menunggu Pembayaran": "badge-menunggu",
    "Sudah Dibayar": "badge-dibayar",
    "Diproses": "badge-diproses",
    "Siap Dikirim": "badge-siap",
    "Selesai": "badge-selesai",
    "Dibatalkan": "badge-batal",
  };
  return map[status] || "badge-menunggu";
}

function formatStatusLabel(status) {
  const map = {
    "Menunggu Pembayaran": "Menunggu",
    "Sudah Dibayar": "Dibayar",
    "Diproses": "Diproses",
    "Siap Dikirim": "Siap Kirim",
    "Selesai": "Selesai",
    "Dibatalkan": "Batal",
  };
  return map[status] || status;
}

function showToast(message, icon = "fa-check-circle", bg = "dark") {
  const toast = document.createElement("div");
  toast.className = "toast-item";
  toast.innerHTML = `<i class="fas ${icon}"></i> ${message}`;
  if (bg === "success") toast.style.background = "#2D6A4F";
  else if (bg === "danger") toast.style.background = "#B91C1C";
  else if (bg === "warning") toast.style.background = "#B45309";
  toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(20px)";
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

function updateLastUpdated() {
  const now = new Date();
  const time = now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  lastUpdatedText.textContent = `Terakhir diperbarui: ${time} WIB`;
}

// Login / Logout
loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginError.classList.add("hidden");
  try {
    await signInWithEmailAndPassword(auth, loginEmail.value.trim(), loginPassword.value.trim());
  } catch (error) {
    loginError.textContent = "Email atau password salah.";
    loginError.classList.remove("hidden");
  }
});

logoutBtn.addEventListener("click", async () => {
  await signOut(auth);
});

// Auth State
onAuthStateChanged(auth, (user) => {
  if (user) {
    currentUser = user;
    loginSection.classList.add("hidden");
    adminContent.classList.remove("hidden");
    greetingText.textContent = `Halo, ${user.displayName || "Admin"} 👋`;
    if (!unsubscribeOrders) startListeningOrders();
  } else {
    currentUser = null;
    loginSection.classList.remove("hidden");
    adminContent.classList.add("hidden");
    if (unsubscribeOrders) {
      unsubscribeOrders();
      unsubscribeOrders = null;
    }
    ordersData = [];
    currentFilteredData = [];
    renderTable([]);
    renderStats([]);
    renderMobileCards([]);
  }
});

// Firestore Listener
function startListeningOrders() {
  const q = query(collection(db, "pesanan"), orderBy("createdAt", "desc"));
  unsubscribeOrders = onSnapshot(q,
    (snapshot) => {
      loadingState.classList.add("hidden");
      updateLastUpdated();
      if (snapshot.empty) {
        ordersData = [];
        currentFilteredData = [];
        renderTable([]);
        renderStats([]);
        renderMobileCards([]);
        emptyState.classList.remove("hidden");
        return;
      }
      emptyState.classList.add("hidden");
      ordersData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      applyFiltersAndSearch();
    },
    (error) => {
      console.error("Listener error:", error);
      showToast("Gagal memuat data: " + error.message, "fa-exclamation-circle", "danger");
      loadingState.classList.remove("hidden");
    }
  );
}

// Apply Filters & Search
function applyFiltersAndSearch() {
  const searchTerm = searchInput.value.toLowerCase().trim();
  let filtered = [...ordersData];

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek = new Date(today);
  startOfWeek.setDate(today.getDate() - today.getDay());

  switch (currentFilter) {
    case "hari-ini":
      filtered = filtered.filter(o => {
        if (!o.createdAt) return false;
        const d = o.createdAt.toDate();
        return d >= today;
      });
      break;
    case "minggu-ini":
      filtered = filtered.filter(o => {
        if (!o.createdAt) return false;
        const d = o.createdAt.toDate();
        return d >= startOfWeek;
      });
      break;
    case "belum-proses":
      filtered = filtered.filter(o => o.status !== "Selesai" && o.status !== "Dibatalkan");
      break;
    case "selesai":
      filtered = filtered.filter(o => o.status === "Selesai");
      break;
    default: break;
  }

  if (searchTerm) {
    filtered = filtered.filter(o =>
      (o.nomorOrder && o.nomorOrder.toLowerCase().includes(searchTerm)) ||
      (o.nama && o.nama.toLowerCase().includes(searchTerm)) ||
      (o.whatsapp && o.whatsapp.includes(searchTerm))
    );
  }

  currentFilteredData = filtered;
  renderTable(filtered);
  renderMobileCards(filtered);
  renderStats(filtered);

  if (filtered.length > 0) {
    resultCount.textContent = `${filtered.length} pesanan ditemukan`;
    resultCount.classList.remove("hidden");
  } else {
    resultCount.classList.add("hidden");
  }
}

searchInput.addEventListener("input", applyFiltersAndSearch);

filterBtns.forEach(btn => {
  btn.addEventListener("click", () => {
    filterBtns.forEach(b => b.classList.remove("active", "bg-dark", "text-cream"));
    btn.classList.add("active", "bg-dark", "text-cream");
    currentFilter = btn.dataset.filter;
    applyFiltersAndSearch();
  });
});

// Render Stats
function renderStats(orders) {
  const total = orders.length;
  const omzet = orders.reduce((s, o) => s + (o.totalHarga || 0), 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const baruHariIni = orders.filter(o => {
    if (!o.createdAt) return false;
    const d = o.createdAt.toDate();
    return d >= today;
  }).length;
  const menunggu = orders.filter(o => o.status === "Menunggu Pembayaran").length;
  const diproses = orders.filter(o => o.status === "Diproses" || o.status === "Sudah Dibayar" || o.status === "Siap Dikirim").length;
  const selesai = orders.filter(o => o.status === "Selesai").length;

  const stats = [
    { label: "Total Pesanan", value: total, icon: "fa-box", color: "text-kiwi-dark", filter: "semua" },
    { label: "Omzet", value: formatRupiah(omzet), icon: "fa-rupiah-sign", color: "text-watermelon-dark", filter: "semua" },
    { label: "Baru Hari Ini", value: baruHariIni, icon: "fa-calendar-day", color: "text-mango", filter: "hari-ini" },
    { label: "Menunggu", value: menunggu, icon: "fa-clock", color: "text-orange-400", filter: "belum-proses" },
    { label: "Diproses", value: diproses, icon: "fa-spinner", color: "text-kiwi", filter: "belum-proses" },
    { label: "Selesai", value: selesai, icon: "fa-check-circle", color: "text-green-500", filter: "selesai" },
  ];

  statsContainer.innerHTML = stats.map(s => `
    <div class="stat-card bg-white rounded-2xl p-4 border border-dark/10 shadow-sm hover:shadow-md transition" data-filter="${s.filter}">
      <div class="flex items-center gap-2 text-dark/50 text-xs font-semibold uppercase tracking-wide">
        <i class="fas ${s.icon} ${s.color}"></i>
        <span>${s.label}</span>
      </div>
      <p class="font-display font-700 text-xl mt-1">${s.value}</p>
    </div>
  `).join("");

  document.querySelectorAll(".stat-card").forEach(card => {
    card.addEventListener("click", () => {
      const filter = card.dataset.filter;
      filterBtns.forEach(b => {
        b.classList.remove("active", "bg-dark", "text-cream");
        if (b.dataset.filter === filter) {
          b.classList.add("active", "bg-dark", "text-cream");
        }
      });
      currentFilter = filter;
      applyFiltersAndSearch();
    });
  });
}

// Render Table Desktop
function renderTable(orders) {
  if (!orders.length) {
    tableBody.innerHTML = `
      <tr><td colspan="9" class="py-8 text-center text-dark/40">Tidak ada pesanan yang cocok dengan filter.</td></tr>
    `;
    return;
  }

  tableBody.innerHTML = orders.map((order) => `
    <tr class="table-row-zebra border-b border-dark/5 hover:bg-cream/50 transition">
      <td class="px-4 py-3.5 font-mono text-xs text-dark/70">${order.nomorOrder || "—"}</td>
      <td class="px-4 py-3.5 text-dark/70 whitespace-nowrap">${formatTanggal(order.createdAt)}</td>
      <td class="px-4 py-3.5 font-semibold">${order.nama || "—"}</td>
      <td class="px-4 py-3.5">
        <a href="https://wa.me/${(order.whatsapp || "").replace(/\D/g, "")}" target="_blank" 
           class="text-kiwi-dark font-medium hover:underline flex items-center gap-1">
          <i class="fab fa-whatsapp text-sm"></i> ${order.whatsapp || "—"}
        </a>
      </td>
      <td class="px-4 py-3.5 max-w-[180px]">
        <div class="truncate-detail">${order.alamat || "—"}</div>
        ${order.alamat && order.alamat.length > 60 ? `<button class="text-xs text-watermelon-dark font-medium mt-1 detail-btn" data-id="${order.id}">Lihat Detail</button>` : ""}
      </td>
      <td class="px-4 py-3.5 max-w-[140px]">
        <div class="truncate-detail">${order.catatan && order.catatan !== "-" ? order.catatan : "—"}</div>
        ${order.catatan && order.catatan.length > 40 ? `<button class="text-xs text-watermelon-dark font-medium mt-1 detail-btn" data-id="${order.id}">Lihat Detail</button>` : ""}
      </td>
      <td class="px-4 py-3.5 font-bold text-watermelon-dark whitespace-nowrap">${formatRupiah(order.totalHarga)}</td>
      <td class="px-4 py-3.5">
        <span class="badge-status ${getStatusBadge(order.status)}" data-id="${order.id}" data-status="${order.status}">
          ${formatStatusLabel(order.status)}
        </span>
      </td>
      <td class="px-4 py-3.5">
        <div class="flex flex-wrap items-center gap-1 action-buttons">
          <button class="detail-btn text-dark/50 hover:text-watermelon-dark p-1.5 rounded-lg hover:bg-watermelon/10 transition" data-id="${order.id}" title="Detail">
            <i class="fas fa-eye text-sm"></i>
          </button>
          <a href="https://wa.me/${(order.whatsapp || "").replace(/\D/g, "")}" target="_blank" class="text-dark/50 hover:text-green-500 p-1.5 rounded-lg hover:bg-green-50 transition" title="Chat WhatsApp">
            <i class="fab fa-whatsapp text-sm"></i>
          </a>
          <select class="status-dropdown text-xs" data-id="${order.id}" data-current="${order.status}">
            <option value="Menunggu Pembayaran" ${order.status === "Menunggu Pembayaran" ? "selected" : ""}>Menunggu</option>
            <option value="Sudah Dibayar" ${order.status === "Sudah Dibayar" ? "selected" : ""}>Dibayar</option>
            <option value="Diproses" ${order.status === "Diproses" ? "selected" : ""}>Diproses</option>
            <option value="Siap Dikirim" ${order.status === "Siap Dikirim" ? "selected" : ""}>Siap Kirim</option>
            <option value="Selesai" ${order.status === "Selesai" ? "selected" : ""}>Selesai</option>
            <option value="Dibatalkan" ${order.status === "Dibatalkan" ? "selected" : ""}>Batal</option>
          </select>
          <button class="delete-btn text-dark/50 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-50 transition" data-id="${order.id}" data-nomor="${order.nomorOrder}" title="Hapus">
            <i class="fas fa-trash text-sm"></i>
          </button>
        </div>
      </td>
    </tr>
  `).join("");

  document.querySelectorAll(".detail-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.id;
      const order = ordersData.find(o => o.id === id);
      if (order) openDetail(order);
    });
  });

  document.querySelectorAll(".badge-status").forEach(badge => {
    badge.addEventListener("click", () => {
      const row = badge.closest("tr");
      const dropdown = row?.querySelector(".status-dropdown");
      if (dropdown) {
        dropdown.focus();
        dropdown.click();
      }
    });
  });

  document.querySelectorAll(".status-dropdown").forEach(select => {
    select.addEventListener("change", async (e) => {
      const id = e.target.dataset.id;
      const newStatus = e.target.value;
      await updateOrderStatus(id, newStatus);
    });
  });

  document.querySelectorAll(".delete-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.id;
      const nomor = btn.dataset.nomor;
      if (confirm(`Yakin ingin menghapus pesanan #${nomor}?`)) {
        deleteOrder(id);
      }
    });
  });
}

// Render Mobile Cards
function renderMobileCards(orders) {
  if (!orders.length) {
    mobileCardList.innerHTML = `
      <div class="text-center py-8 text-dark/40">
        <i class="fas fa-inbox text-2xl mb-2"></i>
        <p>Tidak ada pesanan yang cocok.</p>
      </div>
    `;
    return;
  }

  mobileCardList.innerHTML = orders.map((order) => `
    <div class="bg-white rounded-2xl border border-dark/10 p-4 shadow-sm hover:shadow-md transition">
      <div class="flex items-center justify-between mb-2">
        <span class="font-mono text-xs text-dark/70">${order.nomorOrder || "—"}</span>
        <span class="badge-status ${getStatusBadge(order.status)} text-[10px]">${formatStatusLabel(order.status)}</span>
      </div>
      <div class="flex items-center justify-between mb-1">
        <span class="font-semibold text-sm">${order.nama || "—"}</span>
        <span class="font-bold text-watermelon-dark text-sm">${formatRupiah(order.totalHarga)}</span>
      </div>
      <a href="https://wa.me/${(order.whatsapp || "").replace(/\D/g, "")}" target="_blank" 
         class="text-kiwi-dark text-xs hover:underline flex items-center gap-1 mb-2">
        <i class="fab fa-whatsapp"></i> ${order.whatsapp || "—"}
      </a>
      <div class="flex flex-wrap items-center gap-1 mt-2 pt-2 border-t border-dark/5">
        <button class="detail-btn text-dark/50 hover:text-watermelon-dark p-1.5 rounded-lg hover:bg-watermelon/10 transition text-xs" data-id="${order.id}">
          <i class="fas fa-eye"></i> Detail
        </button>
        <a href="https://wa.me/${(order.whatsapp || "").replace(/\D/g, "")}" target="_blank" class="text-dark/50 hover:text-green-500 p-1.5 rounded-lg hover:bg-green-50 transition text-xs">
          <i class="fab fa-whatsapp"></i> Chat
        </a>
        <select class="status-dropdown text-xs flex-1 min-w-[100px]" data-id="${order.id}" data-current="${order.status}">
          <option value="Menunggu Pembayaran" ${order.status === "Menunggu Pembayaran" ? "selected" : ""}>Menunggu</option>
          <option value="Sudah Dibayar" ${order.status === "Sudah Dibayar" ? "selected" : ""}>Dibayar</option>
          <option value="Diproses" ${order.status === "Diproses" ? "selected" : ""}>Diproses</option>
          <option value="Siap Dikirim" ${order.status === "Siap Dikirim" ? "selected" : ""}>Siap Kirim</option>
          <option value="Selesai" ${order.status === "Selesai" ? "selected" : ""}>Selesai</option>
          <option value="Dibatalkan" ${order.status === "Dibatalkan" ? "selected" : ""}>Batal</option>
        </select>
        <button class="delete-btn text-dark/50 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-50 transition text-xs" data-id="${order.id}" data-nomor="${order.nomorOrder}">
          <i class="fas fa-trash"></i>
        </button>
      </div>
    </div>
  `).join("");

  document.querySelectorAll("#mobileCardList .detail-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.id;
      const order = ordersData.find(o => o.id === id);
      if (order) openDetail(order);
    });
  });

  document.querySelectorAll("#mobileCardList .status-dropdown").forEach(select => {
    select.addEventListener("change", async (e) => {
      const id = e.target.dataset.id;
      const newStatus = e.target.value;
      await updateOrderStatus(id, newStatus);
    });
  });

  document.querySelectorAll("#mobileCardList .delete-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.id;
      const nomor = btn.dataset.nomor;
      if (confirm(`Yakin ingin menghapus pesanan #${nomor}?`)) {
        deleteOrder(id);
      }
    });
  });
}

// Update Status
async function updateOrderStatus(id, status) {
  try {
    await updateDoc(doc(db, "pesanan", id), { status });
    showToast(`Status berhasil diubah menjadi "${formatStatusLabel(status)}"`, "fa-check-circle", "success");
  } catch (error) {
    console.error("Gagal update status:", error);
    showToast("Gagal mengubah status", "fa-exclamation-circle", "danger");
  }
}

// Delete Order
async function deleteOrder(id) {
  try {
    await deleteDoc(doc(db, "pesanan", id));
    showToast("Pesanan berhasil dihapus", "fa-trash", "warning");
  } catch (error) {
    console.error("Gagal hapus:", error);
    showToast("Gagal menghapus pesanan", "fa-exclamation-circle", "danger");
  }
}

// Modal Detail
function openDetail(order) {
  const items = order.items?.map(i => 
    `<div class="flex justify-between text-sm"><span>${i.nama} x${i.qty}</span><span>${formatRupiah(i.subtotal)}</span></div>`
  ).join("") || "";
  detailContent.innerHTML = `
    <div class="space-y-2">
      <div><span class="font-semibold">No. Order:</span> ${order.nomorOrder}</div>
      <div><span class="font-semibold">Tanggal:</span> ${formatTanggal(order.createdAt)}</div>
      <div><span class="font-semibold">Nama:</span> ${order.nama}</div>
      <div><span class="font-semibold">WhatsApp:</span> ${order.whatsapp}</div>
      <div><span class="font-semibold">Alamat:</span> ${order.alamat}</div>
      <div><span class="font-semibold">Catatan:</span> ${order.catatan && order.catatan !== "-" ? order.catatan : "—"}</div>
      <div><span class="font-semibold">Status:</span> <span class="badge-status ${getStatusBadge(order.status)}">${formatStatusLabel(order.status)}</span></div>
      <div class="border-t border-dark/10 pt-2 mt-2">
        <div class="font-semibold mb-1">Detail Pesanan:</div>
        ${items}
        <div class="flex justify-between font-bold mt-2 pt-2 border-t border-dark/10">
          <span>Total</span>
          <span class="text-watermelon-dark">${formatRupiah(order.totalHarga)}</span>
        </div>
      </div>
    </div>
  `;
  detailModal.classList.remove("hidden");
  detailModal.style.display = "flex";
}

closeDetailModal.addEventListener("click", () => {
  detailModal.classList.add("hidden");
  detailModal.style.display = "none";
});

detailModal.addEventListener("click", (e) => {
  if (e.target === detailModal) {
    detailModal.classList.add("hidden");
    detailModal.style.display = "none";
  }
});

// Skeleton
function renderSkeleton() {
  const skeletonRows = Array.from({ length: 5 }, () => `
    <tr>
      <td class="px-4 py-3"><div class="skeleton h-4 w-20"></div></td>
      <td class="px-4 py-3"><div class="skeleton h-4 w-28"></div></td>
      <td class="px-4 py-3"><div class="skeleton h-4 w-24"></div></td>
      <td class="px-4 py-3"><div class="skeleton h-4 w-32"></div></td>
      <td class="px-4 py-3"><div class="skeleton h-4 w-36"></div></td>
      <td class="px-4 py-3"><div class="skeleton h-4 w-20"></div></td>
      <td class="px-4 py-3"><div class="skeleton h-4 w-16"></div></td>
      <td class="px-4 py-3"><div class="skeleton h-6 w-20 rounded-full"></div></td>
      <td class="px-4 py-3"><div class="skeleton h-8 w-28"></div></td>
    </tr>
  `).join("");
  tableBody.innerHTML = skeletonRows;
  loadingState.classList.remove("hidden");
}

renderSkeleton();

statsContainer.innerHTML = Array.from({ length: 6 }, () => `
  <div class="bg-white rounded-2xl p-4 border border-dark/10 shadow-sm">
    <div class="skeleton h-4 w-16 mb-2"></div>
    <div class="skeleton h-8 w-20"></div>
  </div>
`).join("");

setInterval(updateLastUpdated, 30000);

// ============================================================
// FITUR EXPORT LAPORAN DENGAN TANGGAL CUSTOM
// ============================================================

function getFilterLabel() {
  const map = {
    "semua": "Semua Pesanan",
    "hari-ini": "Hari Ini",
    "minggu-ini": "Minggu Ini",
    "belum-proses": "Belum Diproses",
    "selesai": "Selesai"
  };
  return map[currentFilter] || "Semua Pesanan";
}

// Logic pengambilan data berdasarkan tanggal custom
function getDataToExport() {
  const startVal = exportStartDate.value;
  const endVal = exportEndDate.value;

  // Jika user mengisi tanggal, ambil data dari ordersData (seluruh database) dan filter berdasarkan tanggal
  if (startVal && endVal) {
    const start = new Date(startVal);
    const end = new Date(endVal);
    end.setHours(23, 59, 59, 999); // Sampai akhir hari

    return ordersData.filter(o => {
      if (!o.createdAt) return false;
      const d = o.createdAt.toDate();
      return d >= start && d <= end;
    });
  }

  // Jika tanggal kosong, gunakan data yang sedang difilter
  return currentFilteredData;
}

// 1. Export ke Excel (.xlsx)
function exportToExcel() {
  const dataToExport = getDataToExport();
  if (!dataToExport || dataToExport.length === 0) {
    showToast("Tidak ada data untuk diekspor.", "fa-exclamation-circle", "warning");
    return;
  }

  const dataForExcel = dataToExport.map(o => ({
    "No. Order": o.nomorOrder || "-",
    "Tanggal": formatTanggal(o.createdAt),
    "Nama": o.nama || "-",
    "WhatsApp": o.whatsapp || "-",
    "Alamat": o.alamat || "-",
    "Catatan": (o.catatan && o.catatan !== "-") ? o.catatan : "-",
    "Total": o.totalHarga || 0
  }));

  const totalOmzet = dataToExport.reduce((sum, o) => sum + (o.totalHarga || 0), 0);
  dataForExcel.push({
    "No. Order": "TOTAL",
    "Tanggal": "",
    "Nama": "",
    "WhatsApp": "",
    "Alamat": "",
    "Catatan": "",
    "Total": totalOmzet
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(dataForExcel);
  ws['!cols'] = [
    { wch: 15 }, { wch: 20 }, { wch: 15 }, { wch: 15 }, { wch: 30 }, { wch: 20 }, { wch: 15 }
  ];

  XLSX.utils.book_append_sheet(wb, ws, "Laporan");
  
  let label = getFilterLabel();
  if (exportStartDate.value && exportEndDate.value) {
    label = `Periode ${exportStartDate.value} sd ${exportEndDate.value}`;
  }
  
  const fileName = `Laporan_SaladBuahPutri_${label}_${new Date().toISOString().slice(0,10)}.xlsx`;
  XLSX.writeFile(wb, fileName);
  showToast("Berhasil mengekspor file Excel!", "fa-check-circle", "success");
}

// 2. Export ke PDF
function exportToPDF() {
  const dataToExport = getDataToExport();
  if (!dataToExport || dataToExport.length === 0) {
    showToast("Tidak ada data untuk diekspor.", "fa-exclamation-circle", "warning");
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  let title = `Laporan Keuangan - ${getFilterLabel()}`;
  if (exportStartDate.value && exportEndDate.value) {
    title = `Laporan Keuangan - Periode ${exportStartDate.value} sd ${exportEndDate.value}`;
  }

  doc.setFontSize(18);
  doc.text(title, 14, 20);
  doc.setFontSize(10);
  doc.text(`Tanggal Ekspor: ${new Date().toLocaleString("id-ID")}`, 14, 28);

  const tableData = dataToExport.map(o => [
    o.nomorOrder || "-",
    formatTanggal(o.createdAt),
    o.nama || "-",
    o.whatsapp || "-",
    (o.alamat || "-").substring(0, 20),
    (o.catatan && o.catatan !== "-") ? o.catatan : "-",
    formatRupiah(o.totalHarga)
  ]);

  const totalOmzet = dataToExport.reduce((sum, o) => sum + (o.totalHarga || 0), 0);

  doc.autoTable({
    startY: 35,
    head: [["No. Order", "Tanggal", "Nama", "WA", "Alamat", "Catatan", "Total"]],
    body: tableData,
    foot: [["", "", "", "", "", "TOTAL", formatRupiah(totalOmzet)]],
    theme: "striped",
    headStyles: { fillColor: [74, 46, 60] },
    footStyles: { fillColor: [232, 99, 127], textColor: [255, 255, 255], fontStyle: "bold" },
    styles: { fontSize: 8, cellPadding: 2 },
    columnStyles: {
      0: { cellWidth: 25 },
      1: { cellWidth: 30 },
      2: { cellWidth: 25 },
      3: { cellWidth: 25 },
      4: { cellWidth: 40 },
      5: { cellWidth: 25 },
      6: { cellWidth: 30, halign: "right" }
    },
    didDrawPage: function (data) {
      doc.setFontSize(8);
      doc.text("Dicetak dari Dashboard Salad Buah Putri", data.settings.margin.left, doc.internal.pageSize.height - 5);
    }
  });

  let label = getFilterLabel();
  if (exportStartDate.value && exportEndDate.value) {
    label = `Periode_${exportStartDate.value}_sd_${exportEndDate.value}`;
  }
  const fileName = `Laporan_SaladBuahPutri_${label}_${new Date().toISOString().slice(0,10)}.pdf`;
  doc.save(fileName);
  showToast("Berhasil mengekspor file PDF!", "fa-check-circle", "success");
}

// Event listener tombol export
exportExcelBtn.addEventListener("click", exportToExcel);
exportPdfBtn.addEventListener("click", exportToPDF);