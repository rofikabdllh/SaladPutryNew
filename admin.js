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
const mobileContainer = document.getElementById("mobileCardContainer");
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
    "Menunggu Pembayaran": "bg-yellow",
    "Sudah Dibayar": "bg-blue",
    "Diproses": "bg-blue",
    "Siap Dikirim": "bg-blue",
    "Selesai": "bg-green",
    "Dibatalkan": "bg-yellow",
  };
  return map[status] || "bg-yellow";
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
    default: break;
  }

  if (searchTerm) {
    filtered = filtered.filter(o =>
      (o.nomorOrder && o.nomorOrder.toLowerCase().includes(searchTerm)) ||
      (o.nama && o.nama.toLowerCase().includes(searchTerm))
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

// Render Stats (4 Kartu)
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

  const stats = [
    { label: "Total Pesanan", value: total, icon: "fa-box", bg: "bg-blue-50", border: "border-blue-200", iconBg: "bg-blue-200", iconColor: "text-blue-700", textColor: "text-blue-800", badge: "bg-blue-200 text-blue-800" },
    { label: "Omset", value: formatRupiah(omzet), icon: "fa-money-bill-wave", bg: "bg-green-50", border: "border-green-200", iconBg: "bg-green-200", iconColor: "text-green-700", textColor: "text-green-800", badge: "bg-green-200 text-green-800" },
    { label: "Pesanan Baru", value: baruHariIni, icon: "fa-bell", bg: "bg-yellow-50", border: "border-yellow-200", iconBg: "bg-yellow-200", iconColor: "text-yellow-700", textColor: "text-yellow-800", badge: "bg-yellow-200 text-yellow-800" },
    { label: "Menunggu", value: menunggu, icon: "fa-clock", bg: "bg-pink-50", border: "border-pink-200", iconBg: "bg-pink-200", iconColor: "text-pink-700", textColor: "text-pink-800", badge: "bg-pink-200 text-pink-800" },
  ];

  statsContainer.innerHTML = stats.map(s => `
    <div class="${s.bg} border ${s.border} rounded-2xl p-5 shadow-sm relative">
      <div class="flex items-start justify-between">
        <div>
          <p class="text-xs font-semibold uppercase tracking-wide ${s.textColor}">${s.label}</p>
          <p class="text-2xl font-bold ${s.textColor} mt-1">${s.value}</p>
        </div>
        <div class="w-10 h-10 ${s.iconBg} rounded-full flex items-center justify-center ${s.iconColor}">
          <i class="fas ${s.icon} text-sm"></i>
        </div>
      </div>
      <div class="absolute top-3 right-3 ${s.badge} text-[10px] px-2 py-0.5 rounded-full font-semibold">↑ 2%</div>
    </div>
  `).join("");
}

// Render Table Desktop (6 Kolom)
function renderTable(orders) {
  if (!orders.length) {
    tableBody.innerHTML = `
      <tr><td colspan="6" class="py-8 text-center text-dark/40">Tidak ada pesanan yang cocok dengan filter.</td></tr>
    `;
    return;
  }

  tableBody.innerHTML = orders.map((order) => `
    <tr class="table-row-zebra border-b border-dark/5 hover:bg-cream/50 transition">
      <td class="px-4 py-3.5 font-mono text-xs text-dark/70">${order.nomorOrder || "—"}</td>
      <td class="px-4 py-3.5 text-dark/70 whitespace-nowrap">${formatTanggal(order.createdAt)}</td>
      <td class="px-4 py-3.5 font-semibold">${order.nama || "—"}</td>
      <td class="px-4 py-3.5 font-bold text-watermelon-dark whitespace-nowrap">${formatRupiah(order.totalHarga)}</td>
      <td class="px-4 py-3.5">
        <span class="badge-status ${getStatusBadge(order.status)}">${formatStatusLabel(order.status)}</span>
      </td>
      <td class="px-4 py-3.5 text-center relative">
        <div class="action-wrapper">
          <button class="action-btn text-dark/50 hover:text-dark text-lg transition" data-id="${order.id}">
            <i class="fas fa-ellipsis-vertical"></i>
          </button>
          <!-- Dropdown Menu -->
          <div class="action-dropdown" data-id="${order.id}">
            <button class="action-dropdown-item" data-action="detail">Lihat Detail</button>
            <button class="action-dropdown-item" data-action="proses">Proses Pesanan</button>
            <button class="action-dropdown-item" data-action="selesai">Selesaikan</button>
            <button class="action-dropdown-item danger" data-action="hapus">Hapus</button>
          </div>
        </div>
      </td>
    </tr>
  `).join("");

  // Event: Dropdown toggle
  document.querySelectorAll(".action-btn").forEach(btn => {
    btn.removeEventListener("click", toggleDropdown);
    btn.addEventListener("click", toggleDropdown);
  });

  // Event: Dropdown item click
  document.querySelectorAll(".action-dropdown-item").forEach(item => {
    item.removeEventListener("click", handleDropdownAction);
    item.addEventListener("click", handleDropdownAction);
  });
}

// Render Mobile Cards (Max-width: 640px)
function renderMobileCards(orders) {
  if (!orders.length) {
    mobileContainer.innerHTML = `
      <div class="text-center py-8 text-dark/40">
        <i class="fas fa-inbox text-2xl mb-2"></i>
        <p>Tidak ada pesanan yang cocok.</p>
      </div>
    `;
    return;
  }

  mobileContainer.innerHTML = orders.map((order) => `
    <div class="bg-white rounded-2xl border border-dark/10 p-4 shadow-sm relative flex flex-col gap-1">
      <div class="flex items-start justify-between mb-1">
        <span class="font-mono text-xs font-bold text-dark/70">${order.nomorOrder || "—"}</span>
        <div class="action-wrapper">
          <button class="action-btn text-dark/50 hover:text-dark text-lg" data-id="${order.id}">
            <i class="fas fa-ellipsis-vertical"></i>
          </button>
          <div class="action-dropdown" data-id="${order.id}">
            <button class="action-dropdown-item" data-action="detail">Lihat Detail</button>
            <button class="action-dropdown-item" data-action="proses">Proses Pesanan</button>
            <button class="action-dropdown-item" data-action="selesai">Selesaikan</button>
            <button class="action-dropdown-item danger" data-action="hapus">Hapus</button>
          </div>
        </div>
      </div>
      <div class="flex justify-between items-center">
        <span class="font-semibold text-sm">${order.nama || "—"}</span>
        <span class="font-bold text-watermelon-dark text-sm">${formatRupiah(order.totalHarga)}</span>
      </div>
      <div class="flex justify-between items-center mt-1">
        <span class="text-xs text-dark/50">${formatTanggal(order.createdAt)}</span>
        <span class="badge-status ${getStatusBadge(order.status)}">${formatStatusLabel(order.status)}</span>
      </div>
    </div>
  `).join("");

  // Re-attach events for mobile
  document.querySelectorAll("#mobileCardContainer .action-btn").forEach(btn => {
    btn.removeEventListener("click", toggleDropdown);
    btn.addEventListener("click", toggleDropdown);
  });
  document.querySelectorAll("#mobileCardContainer .action-dropdown-item").forEach(item => {
    item.removeEventListener("click", handleDropdownAction);
    item.addEventListener("click", handleDropdownAction);
  });
}

// ============================================================
// DROPDOWN LOGIC
// ============================================================
function toggleDropdown(e) {
  e.stopPropagation();
  const btn = e.currentTarget;
  const id = btn.dataset.id;
  const menu = document.querySelector(`.action-dropdown[data-id="${id}"]`);
  
  // Tutup semua dropdown lain
  document.querySelectorAll('.action-dropdown').forEach(m => {
    if (m !== menu) m.classList.remove('open');
  });
  
  if (menu) menu.classList.toggle('open');
}

// Tutup dropdown saat klik di luar
document.addEventListener('click', () => {
  document.querySelectorAll('.action-dropdown').forEach(m => m.classList.remove('open'));
});

async function handleDropdownAction(e) {
  e.stopPropagation();
  const item = e.currentTarget;
  const action = item.dataset.action;
  const menu = item.closest('.action-dropdown');
  const id = menu.dataset.id;
  const order = ordersData.find(o => o.id === id);
  
  if (menu) menu.classList.remove('open');
  if (!order) return;

  switch (action) {
    case 'detail':
      openDetail(order);
      break;
    case 'proses':
      await updateOrderStatus(id, "Diproses");
      break;
    case 'selesai':
      await updateOrderStatus(id, "Selesai");
      break;
    case 'hapus':
      if (confirm(`Yakin ingin menghapus pesanan #${order.nomorOrder}?`)) {
        await deleteOrder(id);
      }
      break;
  }
}

// ============================================================
// FIRESTORE CRUD
// ============================================================
async function updateOrderStatus(id, status) {
  try {
    await updateDoc(doc(db, "pesanan", id), { status });
    showToast(`Status berhasil diubah menjadi "${formatStatusLabel(status)}"`, "fa-check-circle", "success");
  } catch (error) {
    console.error("Gagal update status:", error);
    showToast("Gagal mengubah status", "fa-exclamation-circle", "danger");
  }
}

async function deleteOrder(id) {
  try {
    await deleteDoc(doc(db, "pesanan", id));
    showToast("Pesanan berhasil dihapus", "fa-trash", "warning");
  } catch (error) {
    console.error("Gagal hapus:", error);
    showToast("Gagal menghapus pesanan", "fa-exclamation-circle", "danger");
  }
}

// ============================================================
// MODAL DETAIL
// ============================================================
function openDetail(order) {
  const items = order.items?.map(i => 
    `<div class="flex justify-between text-sm"><span>${i.nama} x${i.qty}</span><span>${formatRupiah(i.subtotal)}</span></div>`
  ).join("") || "";
  
  detailContent.innerHTML = `
    <div class="space-y-2">
      <div><span class="font-semibold">No. Order:</span> ${order.nomorOrder}</div>
      <div><span class="font-semibold">Tanggal:</span> ${formatTanggal(order.createdAt)}</div>
      <div><span class="font-semibold">Nama:</span> ${order.nama}</div>
      <div><span class="font-semibold">WhatsApp:</span> ${order.whatsapp || "—"}</div>
      <div><span class="font-semibold">Alamat:</span> ${order.alamat || "—"}</div>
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

// ============================================================
// FITUR EXPORT (Excel & PDF) tetap dipertahankan
// ============================================================
function getDataToExport() {
  const startVal = exportStartDate.value;
  const endVal = exportEndDate.value;

  if (startVal && endVal) {
    const start = new Date(startVal);
    start.setHours(0, 0, 0, 0);
    const end = new Date(endVal);
    end.setHours(23, 59, 59, 999);
    return ordersData.filter(o => {
      if (!o.createdAt) return false;
      const d = o.createdAt.toDate();
      return d >= start && d <= end;
    });
  }
  return currentFilteredData;
}

function exportToExcel() {
  const dataToExport = getDataToExport();
  if (!dataToExport.length) {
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
    label = `Periode_${exportStartDate.value}_sd_${exportEndDate.value}`;
  }
  XLSX.writeFile(wb, `Laporan_SaladBuahPutri_${label}_${new Date().toISOString().slice(0,10)}.xlsx`);
  showToast("Berhasil mengekspor file Excel!", "fa-check-circle", "success");
}

function exportToPDF() {
  const dataToExport = getDataToExport();
  if (!dataToExport.length) {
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
    }
  });

  let label = getFilterLabel();
  if (exportStartDate.value && exportEndDate.value) {
    label = `Periode_${exportStartDate.value}_sd_${exportEndDate.value}`;
  }
  doc.save(`Laporan_SaladBuahPutri_${label}_${new Date().toISOString().slice(0,10)}.pdf`);
  showToast("Berhasil mengekspor file PDF!", "fa-check-circle", "success");
}

function getFilterLabel() {
  const map = {
    "semua": "Semua Pesanan",
    "hari-ini": "Hari Ini",
    "minggu-ini": "Minggu Ini",
    "belum-proses": "Belum Diproses"
  };
  return map[currentFilter] || "Semua Pesanan";
}

exportExcelBtn.addEventListener("click", exportToExcel);
exportPdfBtn.addEventListener("click", exportToPDF);

// ============================================================
// SKELETON & INIT
// ============================================================
function renderSkeleton() {
  const skeletonRows = Array.from({ length: 5 }, () => `
    <tr>
      <td class="px-4 py-3"><div class="skeleton h-4 w-20"></div></td>
      <td class="px-4 py-3"><div class="skeleton h-4 w-28"></div></td>
      <td class="px-4 py-3"><div class="skeleton h-4 w-24"></div></td>
      <td class="px-4 py-3"><div class="skeleton h-4 w-16"></div></td>
      <td class="px-4 py-3"><div class="skeleton h-6 w-20 rounded-full"></div></td>
      <td class="px-4 py-3"><div class="skeleton h-8 w-28"></div></td>
    </tr>
  `).join("");
  tableBody.innerHTML = skeletonRows;
  loadingState.classList.remove("hidden");
}

renderSkeleton();

statsContainer.innerHTML = Array.from({ length: 4 }, () => `
  <div class="bg-white rounded-2xl p-4 border border-dark/10 shadow-sm">
    <div class="skeleton h-4 w-16 mb-2"></div>
    <div class="skeleton h-8 w-20"></div>
  </div>
`).join("");

setInterval(updateLastUpdated, 30000);