window.onerror = function(message, source, line, column) {
  alert("YENROWS HATASI:\n" + message + "\nSatır: " + line);
};
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

/* Supabase proje bilgilerini config.js dosyasına girin. */
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

const $ = (id) => document.getElementById(id);
const MONTHS = ["Ocak","Şubat","Mart","Nisan","Mayıs","Haziran","Temmuz","Ağustos","Eylül","Ekim","Kasım","Aralık"];

let CATEGORIES = {
  income: [],
  expense: []
};

async function loadCategories() {
  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .order("name");

  if (error) throw error;

  CATEGORIES = {
    income: data.filter(item => item.type === "income").map(item => item.name),
    expense: data.filter(item => item.type === "expense").map(item => item.name)
  };

  console.log("Yüklenen kategoriler:", CATEGORIES);
}

const fmt = (n) => new Intl.NumberFormat("tr-TR",{style:"currency",currency:"TRY"}).format(Number(n||0));
const yearNow = new Date().getFullYear();
let supabase = null, currentUser = null, transactions = [], customers = [], settings = null;

function toast(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2600)}
function setMessage(id,msg,type=""){const el=$(id);el.textContent=msg;el.className="message "+type}
function validConfig(){return SUPABASE_URL.startsWith("https://") && SUPABASE_ANON_KEY.length>30}
function showLogin(msg=""){
  $("loginView").classList.remove("hidden");
  $("appView").classList.add("hidden");
  $("loginForm").classList.remove("hidden");
  $("resetPasswordView").classList.add("hidden");
  if(msg) setMessage("loginMessage",msg,"error");
}

function showResetPassword(){
  $("loginView").classList.remove("hidden");
  $("appView").classList.add("hidden");
  $("loginForm").classList.add("hidden");
  $("resetPasswordView").classList.remove("hidden");
}
function showApp(){ $("loginView").classList.add("hidden");$("appView").classList.remove("hidden");$("userEmail").textContent=currentUser?.email||""; }
function yearOptions(select, selected=yearNow){select.innerHTML="";for(let y=yearNow-2;y<=yearNow+3;y++){const o=document.createElement("option");o.value=y;o.textContent=y;if(y===Number(selected))o.selected=true;select.append(o)}}
function activeYear(){return Number($("dashboardYear").value||yearNow)}
function initYears(){
  ["dashboardYear","filterYear","reportYear"].forEach(id=>{
    const element=$(id);
    if(element) yearOptions(element);
  });
}

function go(page){
    // Gelir / Gider sayfasından çıkarken boş form durumuna dön
  const currentPage = document.querySelector(".page:not(.hidden)")?.id;

  if (currentPage === "transactionsPage" && page !== "transactions") {
    const form = document.querySelector("#transactionsPage #transactionForm");

    if (form) {
      form.reset();

      const type = form.querySelector("#txType");
      if (type) type.value = "income";

      const incomeRadio = form.querySelector(
        'input[name="txTypeChoice"][value="income"]'
      );

      if (incomeRadio) {
        incomeRadio.checked = true;
        incomeRadio.dispatchEvent(new Event("change", { bubbles: true }));
      }

      const date = form.querySelector("#txDate");
      if (date) date.value = getTodayLocalDate();

      const search = form.querySelector("#txCategorySearch");
      if (search) search.value = "";

      const id = form.querySelector("#transactionId");
      if (id) id.value = "";
    }
  }
  document.querySelectorAll(".page").forEach(x=>x.classList.add("hidden"));
  $(page+"Page").classList.remove("hidden");

  document.querySelectorAll(".nav-item").forEach(b=>
    b.classList.toggle("active",b.dataset.page===page)
  );

  $("pageTitle").textContent=({
    dashboard:"Genel Bakış",
    transactions:"Gelir / Gider",
    customers:"Cari Hesaplar",
    reports:"Yıllık Rapor",
    settings:"Ayarlar",
    "excel-import":"Excel Aktarım Merkezi"
  })[page];

  if(page==="customers") renderCustomers();
  if(page==="reports") renderReports();
  if(page==="transactions") renderTransactions();
  if(page==="excel-import") window.loadExcelArchive?.();
}function yearTransactions(y){return transactions.filter(t=>Number(t.date.slice(0,4))===Number(y))}
function sums(y){const list=yearTransactions(y);const income=list.filter(t=>t.type==="income").reduce((a,t)=>a+Number(t.amount),0);const expense=list.filter(t=>t.type==="expense").reduce((a,t)=>a+Number(t.amount),0);return {income,expense,net:income-expense,list}}
async function loadAll(){const [tx,cus,set]=await Promise.all([
  supabase.from("transactions").select("*").order("date",{ascending:false}),
  supabase.from("customers").select("*").order("name"),
  supabase.from("year_settings").select("*").eq("year",activeYear()).maybeSingle()
]);if(tx.error||cus.error)throw tx.error||cus.error;transactions=tx.data||[];customers=cus.data||[];settings=set.data||{year:activeYear(),opening_balance:0,assets:0,liabilities:0};renderDashboard();renderTransactions();renderCustomers();renderReports();fillCustomerOptions();}
function renderDashboard(){const y=activeYear(),s=sums(y),opening=Number(settings?.opening_balance||0);$("totalIncome").textContent=fmt(s.income);$("totalExpense").textContent=fmt(s.expense);$("netResult").textContent=fmt(s.net);$("netResult").style.color=s.net>=0?"#15966a":"#d85d62";$("closingBalance").textContent=fmt(opening+s.net);
  const bars=MONTHS.map((m,i)=>{const items=s.list.filter(t=>Number(t.date.slice(5,7))===i+1);return {m,inc:items.filter(t=>t.type==="income").reduce((a,t)=>a+Number(t.amount),0),exp:items.filter(t=>t.type==="expense").reduce((a,t)=>a+Number(t.amount),0)}});const max=Math.max(1,...bars.flatMap(b=>[b.inc,b.exp]));$("monthlyChart").innerHTML=bars.map(b=>`<div class="month-col"><div class="bar income" title="Gelir ${fmt(b.inc)}" style="height:${Math.max(1,b.inc/max*100)}%"></div><div class="bar expense" title="Gider ${fmt(b.exp)}" style="height:${Math.max(1,b.exp/max*100)}%"></div><span class="month-label">${b.m.slice(0,3)}</span></div>`).join("");
  $("recentRows").innerHTML=transactions.slice(0,7).map(row=>`<tr><td>${esc(row.date)}</td><td><span class="pill ${row.type}">${row.type==="income"?"Gelir":"Gider"}</span></td><td>${esc(row.category)}</td><td>${esc(row.description||"—")}</td><td class="right amount">${fmt(row.amount)}</td></tr>`).join("")||emptyRow(5,"Henüz kayıt yok");}

function renderTransactions() {
  const y = Number($("filterYear").value || yearNow);
  const month = $("filterMonth").value;
  const type = $("filterType").value;
  const q = $("filterSearch").value.toLocaleLowerCase("tr");

  const rows = transactions.filter(t => {
    const date = t.date || "";

    return (
      Number(date.slice(0, 4)) === y &&
      (month === "all" || date.slice(5, 7) === month) &&
      (type === "all" || t.type === type) &&
      (`${t.category} ${t.description || ""}`)
        .toLocaleLowerCase("tr")
        .includes(q)
    );
  });

  $("transactionRows").innerHTML = rows.map(t => `
    <tr>
      <td>${esc(t.date)}</td>
      <td><span class="pill ${t.type}">${t.type === "income" ? "Gelir" : "Gider"}</span></td>
      <td>${esc(t.category)}</td>
      <td>${esc(t.payment_method || "—")}</td>
      <td>${esc(t.description || "—")}</td>
      <td class="right amount">${fmt(t.amount)}</td>
      <td>
        <div class="row-actions">
          <button class="mini-btn" data-edit="${t.id}">Düzenle</button>
          <button class="mini-btn" data-delete="${t.id}">Sil</button>
        </div>
      </td>
    </tr>
  `).join("") || emptyRow(7, "Bu filtrelerde kayıt bulunamadı");
}



async function deletePassiveCustomer(customerId) {
  if (!allowed("customers_delete")) {
    toast("Cari silme yetkiniz bulunmuyor.");
    return;
  }

  const customer = customers.find(c => c.id === customerId);

  if (!customer) {
    toast("Cari hesap bulunamadı.");
    return;
  }

  if (Number(customer.balance || 0) !== 0) {
    toast("Bakiyesi sıfır olmayan cari silinemez.");
    return;
  }

  if (!confirm(
    `"${customer.name}" isimli pasif cari ve ona bağlı cari hareketleri kalıcı olarak silinecek. Devam edilsin mi?`
  )) {
    return;
  }

  const { error } = await supabase.rpc(
    "delete_customer_with_movements",
    { p_customer_id: customerId }
  );

  if (error) {
    toast("Cari silinemedi: " + error.message);
    return;
  }

  await loadAll();

  toast("Pasif cari ve bağlı hareketleri silindi.");
}

window.deletePassiveCustomer = deletePassiveCustomer;

function renderCustomers() {
  const totalReceivables = customers
    .filter(c => !c.is_closed && Number(c.balance || 0) > 0)
    .reduce((sum, c) => sum + Number(c.balance || 0), 0);

  const totalPayables = customers
    .filter(c => !c.is_closed && Number(c.balance || 0) < 0)
    .reduce((sum, c) => sum + Math.abs(Number(c.balance || 0)), 0);

  const openCount = customers.filter(c => !c.is_closed).length;

  $("customerCount").textContent = customers.length;
  $("customerReceivables").textContent = fmt(totalReceivables);
  $("customerPayables").textContent = fmt(totalPayables);
  $("customerOpenCount").textContent = openCount;

  const activeCustomers = customers.filter(c =>
    Number(c.balance || 0) !== 0
  );

  const passiveCustomers = customers.filter(c =>
    Number(c.balance || 0) === 0
  );

  $("activeCustomerTabCount").textContent = activeCustomers.length;
  $("passiveCustomerTabCount").textContent = passiveCustomers.length;

  const tabs = document.querySelectorAll("[data-customer-tab]");

  tabs.forEach(tab => {
    tab.onclick = () => {
      tabs.forEach(item => item.classList.remove("active"));
      tab.classList.add("active");
      renderCustomers();
    };
  });

  const selectedTab =
    document.querySelector("[data-customer-tab].active")?.dataset.customerTab
    || "active";
  // Aktif cari Excel dışa aktarma butonu
const customerTabs = document.querySelector(
  ".customer-main-panel .customer-tabs"
);

if (customerTabs) {
  let exportButton = document.getElementById(
    "customerExcelExportBtn"
  );

  if (!exportButton) {
    exportButton = document.createElement("button");
    exportButton.id = "customerExcelExportBtn";
    exportButton.type = "button";
    exportButton.className = "customer-excel-export-btn";
    exportButton.innerHTML = "↓ Excel'e Aktar";

    exportButton.onclick = exportActiveCustomersExcel;

    customerTabs.appendChild(exportButton);
  }

  exportButton.style.display =
    selectedTab === "active" ? "inline-flex" : "none";
}

  const search = ($("customerSearch")?.value || "")
    .trim()
    .toLocaleLowerCase("tr-TR");

  const selectedCustomers = (
    selectedTab === "active" ? activeCustomers : passiveCustomers
  ).filter(c =>
    (c.name || "").toLocaleLowerCase("tr-TR").includes(search)
  );

  $("customerRows").innerHTML = selectedCustomers.map(c => {
    const balance = Number(c.balance || 0);

    let status = "Dengede";
    let statusClass = "neutral";

    if (c.is_closed) {
      status = "Kapalı";
      statusClass = "closed";
    } else if (balance > 0) {
  status = "Borç (+)";
  statusClass = "receivable";
} else if (balance < 0) {
  status = "Alacak (-)";
  statusClass = "payable";
}

    return `
      <tr>
        <td>
          <strong
            class="customer-name-link"
            data-customer-detail="${c.id}"
            style="cursor:pointer;"
          >${esc(c.name)}</strong>
        </td>
        <td><span class="customer-status ${statusClass}">${status}</span></td>
        <td class="right amount">${fmt(Math.abs(balance))}</td>
        <td class="right">
  <button class="mini-btn" data-customer-detail="${c.id}">Detayları Gör</button>
 ${selectedTab === "passive" && allowed("customers_delete") ? `
  <button
    class="customer-delete-btn"
    data-delete-customer="${c.id}"
    type="button"
  >Sil</button>
` : ""}
</td>
      </tr>
    `;
  }).join("") || emptyRow(4,
    search
      ? "Aradığınız firmaya ait kayıt bulunamadı."
      : selectedTab === "active"
        ? "Aktif cari bulunmuyor."
        : "Pasif cari bulunmuyor."
  );
}


async function exportActiveCustomersExcel() {
  const button = $("customerExcelExportBtn");

  try {
    if (!window.ExcelJS) {
      throw new Error("Excel kütüphanesi yüklenemedi.");
    }

    button.disabled = true;
    button.textContent = "Hazırlanıyor...";

    // Ekrandaki Aktif Cariler filtresiyle aynı
    const active = customers
      .filter(c => Number(c.balance || 0) !== 0)
      .sort((a, b) =>
        String(a.name || "").localeCompare(String(b.name || ""), "tr")
      );

    // Borç (+) bakiyeler toplam ALACAK
const totalAlacak = active.reduce(
  (sum, c) => sum + Math.max(Number(c.balance || 0), 0),
  0
);

// Alacak (-) bakiyeler toplam ALINAN
const totalAlinan = active.reduce(
  (sum, c) => sum + Math.max(-Number(c.balance || 0), 0),
  0
);

// Net cari bakiye
const netBalance = totalAlacak - totalAlinan;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Yenrows Finans Takip";

    const ws = workbook.addWorksheet("Aktif Cariler", {
      views: [{ state: "frozen", ySplit: 7 }]
    });

    ws.columns = [
      { width: 9 },
      { width: 38 },
      { width: 22 },
      { width: 21 },
      { width: 21 },
      { width: 22 }
    ];

    // Ana başlık
    ws.mergeCells("A1:F1");
    ws.getCell("A1").value =
      "YENROWS | AKTİF CARİ HESAP RAPORU";

    ws.getRow(1).height = 38;

    ws.getCell("A1").fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF10243A" }
    };

    ws.getCell("A1").font = {
      bold: true,
      size: 18,
      color: { argb: "FFFFFFFF" }
    };

    ws.getCell("A1").alignment = {
      horizontal: "center",
      vertical: "middle"
    };

    ws.mergeCells("A2:F2");
    ws.getCell("A2").value =
      "Rapor Tarihi: " + new Date().toLocaleDateString("tr-TR");

    ws.getCell("A2").font = {
      italic: true,
      color: { argb: "FF64748B" }
    };

    // Özet kartları
    ws.mergeCells("A4:B4");
    ws.mergeCells("C4:D4");
    ws.mergeCells("E4:F4");

    ws.mergeCells("A5:B5");
    ws.mergeCells("C5:D5");
    ws.mergeCells("E5:F5");

    ws.getCell("A4").value = "AKTİF CARİ SAYISI";
    ws.getCell("C4").value = "TOPLAM ALACAK";
    ws.getCell("E4").value = "TOPLAM ALINAN";

    ws.getCell("A5").value = active.length;
    ws.getCell("C5").value = totalAlacak;
    ws.getCell("E5").value = totalAlinan;

    ["A4", "C4", "E4"].forEach(address => {
      const cell = ws.getCell(address);
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF183653" }
      };
      cell.font = {
        bold: true,
        color: { argb: "FFFFFFFF" }
      };
      cell.alignment = { horizontal: "center" };
    });

    ["A5", "C5", "E5"].forEach(address => {
      ws.getCell(address).font = {
        bold: true,
        size: 16
      };
      ws.getCell(address).alignment = {
        horizontal: "center"
      };
    });

    ws.getCell("C5").font.color = { argb: "FF21945B" };
    ws.getCell("E5").font.color = { argb: "FFDC3545" };

    // Tablo başlıkları
    ws.getRow(7).values = [
      "SIRA",
      "CARİ ÜNVANI",
      "DURUM",
      "ALACAK",
      "ALINAN",
      "NET BAKİYE"
    ];

    ws.getRow(7).height = 28;

    ws.getRow(7).eachCell(cell => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF183653" }
      };
      cell.font = {
        bold: true,
        color: { argb: "FFFFFFFF" }
      };
      cell.alignment = {
        horizontal: "center",
        vertical: "middle"
      };
    });

    // Cari satırları
    active.forEach((customer, index) => {
      const balance = Number(customer.balance || 0);

      const status = customer.is_closed
        ? "Kapalı"
        : balance > 0
          ? "Borç (+)"
          : balance < 0
            ? "Alacak (-)"
            : "Dengede";

      const row = ws.addRow([
        index + 1,
        customer.name || "",
        status,
        Math.max(balance, 0),
Math.max(-balance, 0),
balance
      ]);

      row.height = 24;

      row.getCell(3).font = {
        bold: true,
        color: {
          argb: customer.is_closed
            ? "FF64748B"
            : balance > 0
              ? "FF21945B"
              : "FFDC3545"
        }
      };

      row.getCell(4).font = { color: { argb: "FF21945B" } };
      row.getCell(5).font = { color: { argb: "FF326DB3" } };

      row.eachCell(cell => {
        cell.border = {
          bottom: {
            style: "thin",
            color: { argb: "FFE2E8F0" }
          }
        };
        cell.alignment = { vertical: "middle" };
      });

      if (index % 2 === 1) {
        row.eachCell(cell => {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF5F7FA" }
          };
        });
      }
    });

    const lastRow = Math.max(8, 7 + active.length);

    if (!active.length) {
      ws.getCell("B8").value = "Aktif cari hesap bulunmuyor.";
    }

    for (let r = 8; r <= lastRow; r++) {
      [4, 5, 6].forEach(col => {
        ws.getCell(r, col).numFmt = '#,##0.00 "₺"';
      });
    }

    ws.autoFilter = {
      from: "A7",
      to: `F${lastRow}`
    };

    // En alt toplam bölümü
    const totalStart = lastRow + 2;

    const totals = [
      ["TOPLAM ALACAK", totalAlacak, "FF21945B"],
      ["TOPLAM ALINAN", totalAlinan, "FF326DB3"],
      ["NET CARİ BAKİYE", netBalance, "FF183653"]
    ];

    totals.forEach((item, index) => {
      const r = totalStart + index;

      ws.mergeCells(`A${r}:C${r}`);
      ws.mergeCells(`D${r}:F${r}`);

      ws.getCell(`A${r}`).value = item[0];
      ws.getCell(`D${r}`).value = item[1];

      ["A", "D"].forEach(col => {
        const cell = ws.getCell(`${col}${r}`);

        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFFFF3E8" }
        };

        cell.font = {
          bold: true,
          size: 13,
          color: { argb: item[2] }
        };
      });

      ws.getCell(`D${r}`).numFmt = '#,##0.00 "₺"';
      ws.getCell(`D${r}`).alignment = {
        horizontal: "right"
      };

      ws.getRow(r).height = 28;
    });

    ws.pageSetup = {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0
    };

    const output = await workbook.xlsx.writeBuffer();

    const blob = new Blob([output], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });

    download(
      blob,
      `yenrows-aktif-cari-raporu-${new Date().toISOString().slice(0, 10)}.xlsx`
    );

    toast("Aktif cari Excel raporu hazırlandı.");

  } catch (error) {
    console.error("Cari Excel raporu hatası:", error);
    toast("Excel oluşturulamadı: " + error.message);

  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "↓ Excel'e Aktar";
    }
  }
}



async function openCustomerDetail(customerId) {
  const customer = customers.find(c => c.id === customerId);

  if (!customer) {
    toast("Cari hesap bulunamadı.");
    return;
  }

  const dialog = $("customerDetailDialog");
  dialog.dataset.customerId = customerId;

  $("customerDetailName").textContent = customer.name;

  const balance = Number(customer.balance || 0);

  $("customerDetailBalance").textContent = fmt(Math.abs(balance));

  const status = $("customerDetailStatus");

  if (customer.is_closed) {
    status.textContent = "Kapalı Cari";
  } else if (balance > 0) {
  status.textContent = "Borç (+)";
} else if (balance < 0) {
  status.textContent = "Alacak (-)";
  } else {
    status.textContent = "Dengede";
  }

  $("customerMovementForm").reset();

  const today = new Date();
  const localDate = new Date(
    today.getTime() - today.getTimezoneOffset() * 60000
  ).toISOString().slice(0, 10);

  $("customerMovementDate").value = localDate;

  const canEdit = allowed("customers_edit");

  $("customerMovementForm").style.display =
    canEdit && !customer.is_closed ? "" : "none";

  $("customerMovementMessage").textContent =
    customer.is_closed ? "Bu cari hesap kapalı olduğu için yeni hareket eklenemez." :
    !canEdit ? "Cari hareket ekleme yetkiniz bulunmuyor." : "";

  customerMovementsExpanded = false;

dialog.showModal();

await loadCustomerMovements(customerId);
}




let customerMovementData = [];
let customerMovementsExpanded = false;

async function loadCustomerMovements(customerId) {
  const rows = $("customerMovementRows");

  rows.innerHTML = `
    <tr><td colspan="4">Hareketler yükleniyor...</td></tr>
  `;

  const { data, error } = await supabase
    .from("customer_movements")
    .select("*")
    .eq("customer_id", customerId)
    .order("movement_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    rows.innerHTML = `
      <tr><td colspan="4">Hareketler yüklenemedi.</td></tr>
    `;
    toast(error.message);
    return;
  }

  customerMovementData = data || [];

  renderCustomerMovements();
}

function renderCustomerMovements() {
  const rows = $("customerMovementRows");
  const toggle = $("customerMovementToggle");

  const movementNames = {
  opening: "Açılış Bakiyesi",
  debit: "Borç (+)",
  payment: "Borç (+)",
  credit: "Alacak (-)",
  collection: "Alacak (-)"
};

  const movementClass = {
    debit: "movement-debit",
    credit: "movement-credit",
    collection: "movement-collection",
    payment: "movement-payment",
    opening: "movement-opening"
  };

  const movementsToShow = customerMovementsExpanded
    ? customerMovementData
    : customerMovementData.slice(0, 3);

  if (toggle) {
    toggle.style.display =
      customerMovementData.length > 3 ? "inline-flex" : "none";

    toggle.textContent = customerMovementsExpanded
      ? "Son 3 Hareket"
      : "Tümünü Gör";
  }

  rows.innerHTML = movementsToShow.map(m => {
    const type = m.movement_type;

    const sign = ["debit", "payment"].includes(type)
  ? "+ "
  : ["credit", "collection"].includes(type)
    ? "− "
    : "";

    return `
      <tr>
        <td>${new Date(m.movement_date + "T00:00:00").toLocaleDateString("tr-TR")}</td>
        <td>
          <span class="movement-badge ${movementClass[type] || ""}">
            ${movementNames[type] || type}
          </span>
        </td>
        <td>${esc(m.description || "-")}</td>
        <td class="right amount ${movementClass[type] || ""}">
          ${sign}${fmt(m.amount)}
        </td>
      </tr>
    `;
  }).join("") || emptyRow(4, "Henüz cari hareket kaydı bulunmuyor.");
}


function toggleCustomerMovements() {
  customerMovementsExpanded = !customerMovementsExpanded;
  renderCustomerMovements();
}

document.addEventListener("click", function(event) {
  if (event.target.closest("#customerMovementToggle")) {
    toggleCustomerMovements();
  }
});


async function saveCustomerMovement(e) {
  e.preventDefault();


  const customerId = $("customerDetailDialog").dataset.customerId;

  if (!customerId) {
    toast("Cari hesap seçilmedi.");
    return;
  }

  const amount = Number($("customerMovementAmount").value);

  if (!Number.isFinite(amount) || amount <= 0) {
    toast("Geçerli bir tutar girin.");
    return;
  }

  const button = $("customerMovementForm").querySelector('button[type="submit"]');

if (button.disabled) return;

button.disabled = true;

  const { data, error } = await supabase.rpc("customer_add_movement", {
    p_customer_id: customerId,
    p_movement_type: $("customerMovementType").value,
    p_amount: amount,
    p_description: $("customerMovementDescription").value.trim() || null,
    p_movement_date: $("customerMovementDate").value
  });

  button.disabled = false;

  if (error) {
    $("customerMovementMessage").textContent = error.message;
    toast(error.message);
    return;
  }

  $("customerMovementForm").reset();

 await loadAll();

const updatedCustomer = customers.find(c => c.id === customerId);

if (updatedCustomer) {
  $("customerDetailBalance").textContent =
    fmt(Math.abs(Number(updatedCustomer.balance || 0)));

  const balance = Number(updatedCustomer.balance || 0);

  $("customerDetailStatus").textContent =
    updatedCustomer.is_closed ? "Kapalı Cari" :
    balance > 0 ? "Borç (+)" :
balance < 0 ? "Alacak (-)" : "Dengede";
}

await loadCustomerMovements(customerId);
  
$("customerDetailDialog").close();
  
toast("Cari hareket kaydedildi.");
}


function renderReports() {
  const y = Number($("reportYear").value || yearNow);
  const selectedMonth = $("reportMonth")?.value || "all";
  const selectedType = $("reportType")?.value || "all";

  const list = yearTransactions(y).filter(t => {
    const date = t.date || "";

    const monthMatch =
      selectedMonth === "all" ||
      date.slice(5, 7) === selectedMonth;

    const typeMatch =
      selectedType === "all" ||
      t.type === selectedType;

    return monthMatch && typeMatch;
  });

  const monthsToShow = selectedMonth === "all"
    ? MONTHS.map((name, i) => ({
        name,
        number: String(i + 1).padStart(2, "0")
      }))
    : [{
        name: MONTHS[Number(selectedMonth) - 1],
        number: selectedMonth
      }];

  let ti = 0;
  let te = 0;

  const rows = monthsToShow.map(month => {
    const a = list.filter(t =>
      (t.date || "").slice(5, 7) === month.number
    );

    const inc = a
      .filter(t => t.type === "income")
      .reduce((v, t) => v + Number(t.amount), 0);

    const exp = a
      .filter(t => t.type === "expense")
      .reduce((v, t) => v + Number(t.amount), 0);

    ti += inc;
    te += exp;

    return `
      <tr>
        <td>${month.name}</td>
        <td class="right">${fmt(inc)}</td>
        <td class="right">${fmt(exp)}</td>
        <td class="right amount">${fmt(inc - exp)}</td>
      </tr>
    `;
  });

  $("reportRows").innerHTML =
    rows.join("") || emptyRow(4, "Bu filtrelerde kayıt bulunamadı");

  $("reportFoot").innerHTML = `
    <tr>
      <th>${selectedMonth === "all" ? "YILLIK TOPLAM" : "AYLIK TOPLAM"}</th>
      <th class="right">${fmt(ti)}</th>
      <th class="right">${fmt(te)}</th>
      <th class="right">${fmt(ti - te)}</th>
    </tr>
  `;

  $("assetsValue").textContent = fmt(settings?.assets || 0);
  $("liabilitiesValue").textContent = fmt(settings?.liabilities || 0);
  $("equityValue").textContent = fmt(
    Number(settings?.assets || 0) - Number(settings?.liabilities || 0)
  );
}
function emptyRow(n,msg){return `<tr><td colspan="${n}" class="muted">${msg}</td></tr>`}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}

function updateTxMethodVisibility() {
  document.querySelectorAll("form").forEach(form => {
    const section = form.querySelector("#txMethodSection");
    if (!section) return;

    const selected = form.querySelector(
      'input[name="txTypeChoice"]:checked'
    );

    const typeSelect = form.querySelector("#txType");
    const currentType = selected?.value || typeSelect?.value || "income";

    if (typeSelect) typeSelect.value = currentType;

    section.style.setProperty(
      "display",
      currentType === "expense" ? "flex" : "none",
      "important"
    );
  });
}

function fillCategories(type, selected = "") {
  const el = $("txCategory");
  const categories = CATEGORIES[type] || [];

  $("txType").value = type;

  el.innerHTML = categories.map(c =>
    `<option value="${esc(c)}">${esc(c)}</option>`
  ).join("");

  if (selected && categories.includes(selected)) {
    el.value = selected;
  } else if (categories.length) {
    el.selectedIndex = 0;
  }

  updateTxTypeVisual();
  updateTxMethodVisibility();
  renderTxCategoryCards();
}

function updateTxTypeVisual() {
  const currentType = $("txType").value;

  document.querySelectorAll('input[name="txTypeChoice"]').forEach(input => {
    input.checked = input.value === currentType;
    input.closest(".tx-type-option")?.classList.toggle(
      "is-selected",
      input.value === currentType
    );
  });

  const methodSection = $("txMethodSection");

  if (methodSection) {
    methodSection.style.display =
      currentType === "expense" ? "" : "none";
  }
}


function renderTxCategoryCards() {
  const wrap = $("txCategoryCards");
  if (!wrap) return;

  const categories = CATEGORIES[$("txType").value] || [];
  const selected = $("txCategory").value;

  const search = ($("txCategorySearch")?.value || "")
    .trim()
    .toLocaleLowerCase("tr-TR");

  if (!search) {
    wrap.innerHTML = "";
    return;
  }

  if (!categories.length) {
    wrap.innerHTML = '<p class="tx-no-category">Bu işlem türü için henüz kategori eklenmemiş.</p>';
    return;
  }

  const filtered = categories
    .filter(name => name.toLocaleLowerCase("tr-TR").includes(search))
    .sort((a, b) => {
      if (a === selected) return -1;
      if (b === selected) return 1;
      return a.localeCompare(b, "tr");
    });

  if (!filtered.length) {
    wrap.innerHTML = '<p class="tx-no-category">Eşleşen kategori bulunamadı.</p>';
    return;
  }

  wrap.innerHTML = filtered.map(name => `
    <button type="button"
      class="tx-category-row ${name === selected ? "is-selected" : ""}"
      data-tx-category="${esc(name)}">
      <span class="tx-category-dot">${name === selected ? "✓" : "•"}</span>
      <span class="tx-category-name">${esc(name)}</span>
      <span class="tx-category-selected">${name === selected ? "SEÇİLDİ" : "SEÇ"}</span>
    </button>
  `).join("");

  wrap.querySelectorAll("[data-tx-category]").forEach(button => {
    button.addEventListener("click", () => {
      const category = button.dataset.txCategory;

     const select = $("txCategory");

let option = [...select.options].find(o => o.value === category);

if (!option) {
  option = new Option(category, category);
  select.add(option);
}

select.value = category;
select.dispatchEvent(new Event("change", { bubbles: true }));

$("txCategorySearch").value = category;

renderTxCategoryCards();
    });
  });
}
function fillCustomerOptions(selected=""){$("txCustomer").innerHTML='<option value="">Cari seçilmedi</option>'+customers.map(c=>`<option value="${c.id}" ${c.id===selected?"selected":""}>${esc(c.name)}</option>`).join("")}
function getTodayLocalDate() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}
function openNewTransaction() {
  $("transactionForm").reset();
  $("txCategorySearch").value = "";

  $("transactionId").value = "";
  $("transactionDialogTitle").textContent = "Yeni Finansal İşlem";

  $("txType").value = "income";
  document.querySelector('input[name="txTypeChoice"][value="income"]').checked = true;

document.querySelectorAll(
  '#transactionForm input[type="date"]'
).forEach(input => {
  input.value = getTodayLocalDate();
});

 fillCategories("income");
document.getElementById("txMethodSection")?.style.setProperty("display", "none", "important");
  updateTxMethodVisibility();

requestAnimationFrame(() => {
  renderTxCategoryCards();
});

fillCustomerOptions();

  $("transactionForm").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

  $("txAmount").focus();
}

async function editTransaction(id) {
  const t = transactions.find(x => x.id === id);
  if (!t) return;

  $("transactionId").value = t.id;
  $("transactionDialogTitle").textContent = "Kaydı düzenle";

  $("txType").value = t.type;

  document.querySelectorAll('input[name="txTypeChoice"]').forEach(input => {
    input.checked = input.value === t.type;
  });

  fillCategories(t.type, t.category);

  $("txDate").value = t.date;
  $("txMethod").value = t.payment_method || "Diğer";
  $("txAmount").value = t.amount;
  $("txDescription").value = t.description || "";

  fillCustomerOptions(t.customer_id || "");

  $("transactionForm").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

  $("txAmount").focus();
}

async function saveTransaction(e) {
  e.preventDefault();

  const id = $("transactionId").value;

  const data = {
    type: $("txType").value,
    date: $("txDate").value,
    category: $("txCategory").value,
    payment_method: $("txMethod").value,
    amount: Number($("txAmount").value),
    description: $("txDescription").value.trim() || null,
    customer_id: $("txCustomer").value || null
  };

  const q = id
    ? supabase.from("transactions").update(data).eq("id", id)
    : supabase.from("transactions").insert({
        ...data,
        created_by: currentUser.id
      });

  const { error } = await q;

  if (error) {
    setMessage("transactionMessage", error.message, "error");
    return;
  }

 
$("transactionForm").reset();

$("transactionId").value = "";
$("transactionDialogTitle").textContent = "Yeni Finansal İşlem";

$("txType").value = "income";
document.querySelector('input[name="txTypeChoice"][value="income"]').checked = true;

fillCategories("income");
fillCustomerOptions();

$("txDate").value = getTodayLocalDate();

  await loadAll();
  toast("Kayıt kaydedildi");
}async function deleteTransaction(id){if(!confirm("Bu finans kaydı silinsin mi?"))return;const {error}=await supabase.from("transactions").delete().eq("id",id);if(error)return toast(error.message);await loadAll();toast("Kayıt silindi")}


// MEVCUT CARİ EKLEME FONKSİYONU
async function addCustomer(e) {
  e.preventDefault();

  const name = $("customerName").value.trim();
  const openingBalance = Number($("customerOpeningBalance").value || 0);
  const openingType = $("customerOpeningType").value;

  if (!name) return;

  if (!Number.isFinite(openingBalance) || openingBalance < 0) {
    toast("Geçerli bir başlangıç tutarı girin.");
    return;
  }

  const balance = openingType === "payable"
    ? -openingBalance
    : openingBalance;

  const { data, error } = await supabase
    .from("customers")
    .insert({
      name,
      balance,
      created_by: currentUser.id
    })
    .select("id")
    .single();

  if (error) {
    toast(error.message);
    return;
  }

  if (openingBalance > 0) {
    const { error: movementError } = await supabase
      .from("customer_movements")
      .insert({
        customer_id: data.id,
        movement_type: "opening",
        amount: openingBalance,
        description: openingType === "payable"
  ? "Açılış bakiyesi - Alacak (-)"
  : "Açılış bakiyesi - Borç (+)",
        movement_date: new Date().toLocaleDateString("en-CA"),
        created_by: currentUser.id
      });

    if (movementError) {
      toast("Cari oluşturuldu ancak açılış hareketi kaydedilemedi: " + movementError.message);
      await loadAll();
      return;
    }
  }

  $("customerDialog").close();
  $("customerForm").reset();

  await loadAll();

   toast("Cari hesap başarıyla oluşturuldu.");
}

async function saveSettings(e) {
  e.preventDefault();

  const y = Number($("settingsYear").value);

  const data = {
    year: y,
    opening_balance: Number($("openingBalance").value || 0),
    assets: Number($("assetsInput").value || 0),
    liabilities: Number($("liabilitiesInput").value || 0),
    updated_by: currentUser.id
  };

  const { error } = await supabase
    .from("year_settings")
    .upsert(data, { onConflict: "year" });

  if (error) return toast(error.message);

  if (y === activeYear()) settings = data;

  await loadAll();

  toast("Yıl ayarları kaydedildi");
}

async function saveAnnualExcelArchive(
  blob,
  fileName,
  year,
  monthFilter,
  typeFilter,
  totals = {}
) {
  const user = (await supabase.auth.getUser()).data.user;

  if (!user) {
    throw new Error("Arşiv kaydı için oturum bulunamadı.");
  }

 // Supabase Storage için güvenli dosya adı oluştur
const safeStorageFileName = (
  String(fileName || "yillik-rapor.xlsx")
    .replace(/[ıİ]/g, char => char === "ı" ? "i" : "I")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180)
) || "yillik-rapor.xlsx";

const storagePath =
  `${user.id}/${year}/${Date.now()}-${safeStorageFileName}`;

  const { error: uploadError } = await supabase.storage
    .from("excel-annual-archive")
    .upload(storagePath, blob, {
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      upsert: false
    });

  if (uploadError) throw uploadError;

  const { error: insertError } = await supabase
    .from("excel_annual_archive")
    .insert({
      year,
      month_filter: monthFilter,
      type_filter: typeFilter,
      file_name: fileName,
      storage_path: storagePath,
      file_size: blob.size,
      created_by: user.id,
      total_income: Number(totals.totalIncome || 0),
      total_expense: Number(totals.totalExpense || 0),
      net_balance: Number(totals.netBalance || 0)
    });

  if (insertError) {
    await supabase.storage
      .from("excel-annual-archive")
      .remove([storagePath]);

    throw insertError;
  }

  return true;
}


async function loadAnnualExcelArchive() {
  const list = $("yenrowsAnnualArchiveList");
  if (!list) return;

  list.innerHTML = `
    <div class="yenrows-annual-empty">
      <div>⏳</div>
      <h3>Arşiv yükleniyor...</h3>
      <p>Yıllık Excel dosyaları getiriliyor.</p>
    </div>
  `;

  try {
    const { data, error } = await supabase
      .from("excel_annual_archive")
      .select("*")
      .order("year", { ascending: false });

    if (error) throw error;

    if (!data || data.length === 0) {
      list.innerHTML = `
        <div class="yenrows-annual-empty">
          <div>📁</div>
          <h3>Henüz yıllık rapor yok</h3>
          <p>Oluşturduğun yıllık Excel raporları burada listelenecek.</p>
        </div>
      `;
      return;
    }

    const money = value =>
      Number(value || 0).toLocaleString("tr-TR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }) + " ₺";

    list.innerHTML = `
      <div class="annual-preview">

        <div class="annual-preview-head">
          <div>
            <h3>Yıllık Excel Arşivi</h3>
            <p>Yıllık finansal raporların ve sonuçların.</p>
          </div>

          <input
            class="annual-search"
            id="yenrowsAnnualSearch"
            placeholder="Dosya adı veya yıl ara..."
          >
        </div>

        <div class="annual-table-wrap">
          <table>
            <thead>
              <tr>
                <th>YIL</th>
                <th>RAPOR DOSYASI</th>
                <th>TOPLAM GELİR</th>
                <th>TOPLAM GİDER</th>
                <th>NET BAKİYE</th>
                <th>İŞLEM</th>
              </tr>
            </thead>

            <tbody id="yenrowsAnnualPreviewRows">
              ${data.map(item => `
                <tr>
                  <td>
                    <span class="annual-year">${item.year}</span>
                  </td>

                  <td>
                    <div class="annual-file">${item.file_name}</div>
                    <div class="annual-muted">
                      ${new Date(item.created_at).toLocaleDateString("tr-TR")}
                    </div>
                  </td>

                  <td style="color:#15945b;font-weight:700">
                    ${money(item.total_income)}
                  </td>

                  <td style="color:#d9534f;font-weight:700">
                    ${money(item.total_expense)}
                  </td>

                  <td style="font-weight:800">
                    ${money(item.net_balance)}
                  </td>

                  <td>
                    
<div class="annual-actions">

  <button
    type="button"
    class="annual-detail-btn"
    data-annual-detail="${item.id}">
    İçeriği Gör
  </button>

  <button
    type="button"
    class="annual-download-btn"
    data-annual-download="${item.id}">
    Excel'i İndir
  </button>

  <button
    type="button"
    class="annual-delete-btn"
    data-annual-delete="${item.id}">
    Sil
  </button>

</div>

                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>

        <div class="annual-preview-count">
          ${data.length} yıllık rapor listeleniyor.
        </div>

      </div>
    `;

    document.getElementById("yenrowsAnnualSearch")
      ?.addEventListener("input", event => {

        const query = event.target.value.toLocaleLowerCase("tr-TR");

        document.querySelectorAll(
          "#yenrowsAnnualPreviewRows tr"
        ).forEach(row => {
          row.style.display =
            row.textContent.toLocaleLowerCase("tr-TR").includes(query)
              ? ""
              : "none";
        });
      });

  } catch (error) {
    console.error("Yıllık arşiv yükleme hatası:", error);

    list.innerHTML = `
      <div class="yenrows-annual-empty">
        <div>⚠️</div>
        <h3>Arşiv yüklenemedi</h3>
        <p>${error.message}</p>
      </div>
    `;
  }
}

window.saveAnnualExcelArchive = saveAnnualExcelArchive;
window.loadAnnualExcelArchive = loadAnnualExcelArchive;

// YILLIK EXCEL ARŞİVİ - DETAY PENCERESİ
async function openAnnualArchiveDetail(id) {
  let dialog = document.getElementById("annualArchiveDetailDialog");

  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "annualArchiveDetailDialog";
    dialog.className = "app-dialog";
    document.body.appendChild(dialog);
  }

  if (dialog.open) dialog.close();

  dialog.innerHTML = `
    <h3>Yıllık Excel raporu yükleniyor...</h3>
    <p class="muted">Dosya okunuyor.</p>
  `;

  dialog.showModal();

  // Detay penceresinin tasarımı
  if (!document.getElementById("annualDetailPermanentStyle")) {
    const style = document.createElement("style");
    style.id = "annualDetailPermanentStyle";

    style.textContent = `
      #annualArchiveDetailDialog {
        width:min(980px,calc(100% - 24px));
        max-width:980px;
        max-height:90vh;
        padding:22px;
        border:0;
        border-radius:20px;
        overflow:auto;
        box-sizing:border-box;
      }

      #annualArchiveDetailDialog::backdrop {
        background:rgba(16,36,58,.58);
        backdrop-filter:blur(3px);
      }

      #annualArchiveDetailDialog .annual-detail-head {
        display:flex;
        align-items:center;
        justify-content:space-between;
        gap:12px;
        margin-bottom:8px;
      }

      #annualArchiveDetailDialog .annual-detail-head h3 {
        margin:0;
        color:#183653;
      }

      #annualArchiveDetailDialog .annual-detail-close {
        border:0;
        border-radius:10px;
        background:#fff0e5;
        color:#df5c12;
        padding:10px 14px;
        cursor:pointer;
      }

      #annualArchiveDetailDialog .annual-detail-year-summary {
        display:grid;
        grid-template-columns:repeat(3,minmax(0,1fr));
        gap:10px;
        margin:18px 0;
      }

      #annualArchiveDetailDialog .annual-detail-card {
        min-width:0;
        padding:14px;
        border:1px solid #e2e8f0;
        border-radius:13px;
        background:white;
        box-shadow:0 4px 14px rgba(16,36,58,.05);
      }

      #annualArchiveDetailDialog .annual-detail-card span {
        display:block;
        color:#64748b;
        font-size:12px;
        font-weight:700;
        margin-bottom:9px;
      }

      #annualArchiveDetailDialog .annual-detail-card strong {
        display:block;
        font-size:17px;
        overflow-wrap:anywhere;
      }

      #annualArchiveDetailDialog .annual-detail-card:nth-child(1) {
        border-top:4px solid #21945b;
      }

      #annualArchiveDetailDialog .annual-detail-card:nth-child(2) {
        border-top:4px solid #e87535;
      }

      #annualArchiveDetailDialog .annual-detail-card:nth-child(3) {
        border-top:4px solid #326db3;
      }

      #annualArchiveDetailDialog .annual-detail-month-area {
        margin:20px 0;
        padding:16px;
        border-radius:15px;
        background:#f5f7fa;
      }

      #annualArchiveDetailDialog .annual-detail-month-area h4 {
        margin:0 0 12px;
      }

      #annualArchiveDetailDialog .annual-detail-months {
        display:grid;
        grid-template-columns:repeat(6,minmax(0,1fr));
        gap:8px;
      }

      #annualArchiveDetailDialog .annual-detail-month {
        min-width:0;
        padding:10px 4px;
        border:1px solid #e1e7ef;
        border-radius:10px;
        background:white;
        color:#183653;
        font-weight:700;
        cursor:pointer;
      }

      #annualArchiveDetailDialog .annual-detail-month.active {
        background:linear-gradient(135deg,#f58a36,#df5c12);
        color:white;
        border-color:#df5c12;
      }

      #annualArchiveDetailDialog .annual-detail-layout {
        display:grid;
        grid-template-columns:155px minmax(0,1fr);
        gap:14px;
        align-items:start;
      }

      #annualArchiveDetailDialog .annual-detail-menu {
        display:flex;
        flex-direction:column;
        gap:10px;
      }

      #annualArchiveDetailDialog .annual-detail-menu button {
        min-height:100px;
        padding:12px 6px;
        border:1px solid #e2e8f0;
        border-radius:14px;
        background:#f5f7fa;
        color:#183653;
        display:flex;
        flex-direction:column;
        justify-content:center;
        align-items:center;
        gap:7px;
        cursor:pointer;
      }

      #annualArchiveDetailDialog .annual-detail-menu button.active {
        background:linear-gradient(135deg,#f58a36,#df5c12);
        color:white;
        border-color:#df5c12;
      }

      #annualArchiveDetailDialog .annual-detail-menu button span {
        font-size:23px;
      }

      #annualArchiveDetailDialog .annual-detail-menu button small {
        font-size:11px;
      }

      #annualArchiveDetailDialog .annual-detail-content {
        min-width:0;
        padding:14px;
        border:1px solid #e2e8f0;
        border-radius:14px;
        background:white;
      }

      #annualArchiveDetailDialog .annual-detail-content h4 {
        margin-top:0;
      }

      #annualArchiveDetailDialog .annual-detail-table {
        max-height:390px;
        overflow:auto;
      }

      #annualArchiveDetailDialog .annual-detail-table table {
        width:100%;
        min-width:240px;
      }

      #annualArchiveDetailDialog .annual-detail-month-summary {
        margin-top:18px;
        display:grid;
        grid-template-columns:repeat(3,minmax(0,1fr));
        gap:10px;
      }

      #annualArchiveDetailDialog .annual-month-total {
        padding:13px;
        border:1px solid #e2e8f0;
        border-radius:12px;
        background:#fff;
        min-width:0;
      }

      #annualArchiveDetailDialog .annual-month-total span {
        display:block;
        color:#64748b;
        font-size:11px;
        margin-bottom:7px;
      }

      #annualArchiveDetailDialog .annual-month-total strong {
        display:block;
        font-size:15px;
        overflow-wrap:anywhere;
      }

      #annualArchiveDetailDialog .annual-detail-btn {
        background:#fff0e5;
        color:#bd5a16;
        border:1px solid #f5c39f;
        border-radius:9px;
        padding:8px 11px;
        cursor:pointer;
        font-weight:700;
      }

      @media(max-width:560px) {
        #annualArchiveDetailDialog {
          padding:14px;
          width:calc(100% - 16px);
          max-height:92vh;
        }

        #annualArchiveDetailDialog .annual-detail-months {
          grid-template-columns:repeat(4,minmax(0,1fr));
          gap:6px;
        }

        #annualArchiveDetailDialog .annual-detail-layout {
          grid-template-columns:100px minmax(0,1fr);
          gap:8px;
        }

        #annualArchiveDetailDialog .annual-detail-menu button {
          min-height:90px;
        }

        #annualArchiveDetailDialog .annual-detail-menu button strong {
          font-size:12px;
        }

        #annualArchiveDetailDialog .annual-detail-content {
          padding:8px;
        }

        #annualArchiveDetailDialog .annual-detail-year-summary,
        #annualArchiveDetailDialog .annual-detail-month-summary {
          grid-template-columns:1fr;
        }
      }
    `;

    document.head.appendChild(style);
  }

  const safe = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  const money = value =>
    Number(value || 0).toLocaleString("tr-TR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }) + " ₺";

  try {
    const { data: record, error } = await supabase
      .from("excel_annual_archive")
      .select("*")
      .eq("id", id)
      .single();

    if (error) throw error;

    const { data: signed, error: signedError } = await supabase.storage
      .from("excel-annual-archive")
      .createSignedUrl(record.storage_path, 60);

    if (signedError) throw signedError;

    const response = await fetch(signed.signedUrl);

    if (!response.ok) {
      throw new Error("Excel dosyası okunamadı.");
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await response.arrayBuffer());

    const sheet = workbook.getWorksheet("Aylık Gelir-Gider");

    if (!sheet) {
      throw new Error("Aylık Gelir-Gider sayfası bulunamadı.");
    }

    const months = [
      "Ocak", "Şubat", "Mart", "Nisan",
      "Mayıs", "Haziran", "Temmuz", "Ağustos",
      "Eylül", "Ekim", "Kasım", "Aralık"
    ];

    const normalize = value =>
      String(value || "").trim().toLocaleUpperCase("tr-TR");

    const getLabel = row =>
      String(
        sheet.getCell(row, 1).text ||
        sheet.getCell(row, 1).value ||
        ""
      ).trim();

    const getAmount = (row, col) => {
      const raw = sheet.getCell(row, col).value;

      const value =
        raw && typeof raw === "object" && "result" in raw
          ? raw.result
          : raw;

      const number = Number(value || 0);

      return Number.isFinite(number) ? number : 0;
    };

    let incomeHeader = 0;
    let expenseHeader = 0;
    let incomeTotalRow = 0;
    let expenseTotalRow = 0;
    let netTotalRow = 0;

    for (let r = 1; r <= sheet.rowCount; r++) {
      const label = normalize(getLabel(r));

      if (label === "GELİRLER") incomeHeader = r;
      if (label === "GİDERLER") expenseHeader = r;
      if (label === "TOPLAM GELİR") incomeTotalRow = r;
      if (label === "TOPLAM GİDER") expenseTotalRow = r;

      if (
        label === "AYLIK NET SONUÇ" ||
        label === "NET SONUÇ"
      ) {
        netTotalRow = r;
      }
    }

    if (!incomeHeader || !expenseHeader) {
      throw new Error("Gelir veya gider bölümü bulunamadı.");
    }

    const incomeItems = [];

    for (let r = incomeHeader + 1; r < expenseHeader; r++) {
      const name = getLabel(r);

      if (!name || normalize(name).includes("TOPLAM")) continue;

      incomeItems.push({
        name,
        values: months.map((_, index) =>
          getAmount(r, index + 2)
        )
      });
    }

    const expenseItems = [];

    for (let r = expenseHeader + 1; r <= sheet.rowCount; r++) {
      const name = getLabel(r);
      const normalizedName = normalize(name);

      if (
        normalizedName.includes("TOPLAM GİDER") ||
        normalizedName.includes("AYLIK NET") ||
        normalizedName === "NET SONUÇ"
      ) {
        break;
      }

      if (!name) continue;

      expenseItems.push({
        name,
        values: months.map((_, index) =>
          getAmount(r, index + 2)
        )
      });
    }

    if (!incomeItems.length || !expenseItems.length) {
      throw new Error("Gelir veya gider kalemleri okunamadı.");
    }

    const monthData = months.map((name, index) => {
      const col = index + 2;

      const income = incomeTotalRow
        ? getAmount(incomeTotalRow, col)
        : incomeItems.reduce(
            (sum, item) => sum + item.values[index], 0
          );

      const expense = expenseTotalRow
        ? getAmount(expenseTotalRow, col)
        : expenseItems.reduce(
            (sum, item) => sum + item.values[index], 0
          );

      const net = netTotalRow
        ? getAmount(netTotalRow, col)
        : income - expense;

      return { name, income, expense, net };
    });

    let selectedMonth = monthData.findIndex(
      month => month.income !== 0 || month.expense !== 0
    );

    if (selectedMonth < 0) selectedMonth = 0;

    let selectedType = "income";

    dialog.innerHTML = `
      <div class="annual-detail-head">
        <h3>${safe(record.year)} - Yıllık Excel İçeriği</h3>
        <button type="button"
                class="annual-detail-close"
                data-annual-detail-close>✕</button>
      </div>

      <p class="muted">${safe(record.file_name)}</p>

      <div>
        <h4>Yıllık Genel Toplamlar</h4>

        <div class="annual-detail-year-summary">
          <div class="annual-detail-card">
            <span>YILLIK TOPLAM GELİR</span>
            <strong style="color:#21945b">
              ${money(record.total_income)}
            </strong>
          </div>

          <div class="annual-detail-card">
            <span>YILLIK TOPLAM GİDER</span>
            <strong style="color:#dc3545">
              ${money(record.total_expense)}
            </strong>
          </div>

          <div class="annual-detail-card">
            <span>YILLIK NET BAKİYE</span>
            <strong>${money(record.net_balance)}</strong>
          </div>
        </div>
      </div>

      <div class="annual-detail-month-area">
        <h4>İncelemek İstediğiniz Ayı Seçin</h4>

        <div class="annual-detail-months">
          ${months.map((month, index) => `
            <button type="button"
                    class="annual-detail-month"
                    data-annual-month="${index}">
              ${month}
            </button>
          `).join("")}
        </div>
      </div>

      <div class="annual-detail-layout">
        <div class="annual-detail-menu">
          <button type="button"
                  class="active"
                  data-annual-section="income">
            <span>↗</span>
            <strong>GELİRLER</strong>
            <small>Gelir kalemleri</small>
          </button>

          <button type="button"
                  data-annual-section="expense">
            <span>↘</span>
            <strong>GİDERLER</strong>
            <small>Gider kalemleri</small>
          </button>
        </div>

        <div class="annual-detail-content">
          <h4 id="annualDetailTableTitle"></h4>

          <div class="annual-detail-table">
            <table>
              <thead>
                <tr>
                  <th>Açıklama</th>
                  <th style="text-align:right">Tutar</th>
                </tr>
              </thead>

              <tbody id="annualDetailRows"></tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="annual-detail-month-summary">
        <div class="annual-month-total">
          <span id="annualMonthIncomeLabel">AYLIK GELİR</span>
          <strong id="annualMonthIncome" style="color:#21945b"></strong>
        </div>

        <div class="annual-month-total">
          <span id="annualMonthExpenseLabel">AYLIK GİDER</span>
          <strong id="annualMonthExpense" style="color:#dc3545"></strong>
        </div>

        <div class="annual-month-total">
          <span id="annualMonthNetLabel">AYLIK NET SONUÇ</span>
          <strong id="annualMonthNet"></strong>
        </div>
      </div>

      <div style="text-align:right;margin-top:18px">
        <button type="button"
                class="primary"
                data-annual-detail-close>
          Kapat
        </button>
      </div>
    `;

    function updateDetail() {
      const current = monthData[selectedMonth];

      const items = selectedType === "income"
        ? incomeItems
        : expenseItems;

      document.getElementById("annualDetailTableTitle").textContent =
        current.name + " " + record.year +
        (selectedType === "income"
          ? " - Gelir Kalemleri"
          : " - Gider Kalemleri");

      document.getElementById("annualDetailRows").innerHTML =
        items.length
          ? items.map(item => `
              <tr>
                <td>${safe(item.name)}</td>
                <td style="text-align:right;white-space:nowrap;">
                  ${money(item.values[selectedMonth])}
                </td>
              </tr>
            `).join("")
          : '<tr><td colspan="2">Kayıt bulunamadı.</td></tr>';

      document.getElementById("annualMonthIncomeLabel").textContent =
        current.name.toLocaleUpperCase("tr-TR") + " GELİR";

      document.getElementById("annualMonthExpenseLabel").textContent =
        current.name.toLocaleUpperCase("tr-TR") + " GİDER";

      document.getElementById("annualMonthNetLabel").textContent =
        current.name.toLocaleUpperCase("tr-TR") + " NET SONUÇ";

      document.getElementById("annualMonthIncome").textContent =
        money(current.income);

      document.getElementById("annualMonthExpense").textContent =
        money(current.expense);

      const netElement = document.getElementById("annualMonthNet");

      netElement.textContent = money(current.net);
      netElement.style.color =
        current.net >= 0 ? "#21945b" : "#dc3545";

      dialog.querySelectorAll("[data-annual-month]").forEach(button => {
        button.classList.toggle(
          "active",
          Number(button.dataset.annualMonth) === selectedMonth
        );
      });
    }

    dialog.querySelectorAll("[data-annual-month]").forEach(button => {
      button.addEventListener("click", () => {
        selectedMonth = Number(button.dataset.annualMonth);
        updateDetail();
      });
    });

    dialog.querySelectorAll("[data-annual-section]").forEach(button => {
      button.addEventListener("click", () => {
        selectedType = button.dataset.annualSection;

        dialog.querySelectorAll("[data-annual-section]").forEach(tab => {
          tab.classList.toggle("active", tab === button);
        });

        updateDetail();
      });
    });

    dialog.querySelectorAll("[data-annual-detail-close]").forEach(button => {
      button.addEventListener("click", () => dialog.close());
    });

    updateDetail();

  } catch (error) {
    console.error("Yıllık detay hatası:", error);

    dialog.innerHTML = `
      <h3>Yıllık rapor açılamadı</h3>
      <p>${safe(error.message)}</p>
      <button type="button"
              class="primary"
              data-annual-detail-close>Kapat</button>
    `;

    dialog.querySelector("[data-annual-detail-close]")
      ?.addEventListener("click", () => dialog.close());
  }
}

window.openAnnualArchiveDetail = openAnnualArchiveDetail;

// Yıllık arşiv detay butonu
document.addEventListener("click", event => {
  const button = event.target.closest("[data-annual-detail]");
  if (!button) return;

  openAnnualArchiveDetail(button.dataset.annualDetail);
});

async function downloadAnnualExcelArchive(id) {
  try {
    const { data: record, error } = await supabase
      .from("excel_annual_archive")
      .select("file_name, storage_path")
      .eq("id", id)
      .single();

    if (error) throw error;

    const { data, error: urlError } = await supabase.storage
      .from("excel-annual-archive")
      .createSignedUrl(record.storage_path, 60);

    if (urlError) throw urlError;

    const link = document.createElement("a");
    link.href = data.signedUrl;
    link.download = record.file_name;
    document.body.appendChild(link);
    link.click();
    link.remove();

    toast("Yıllık Excel dosyası indiriliyor.");

  } catch (error) {
    console.error("Yıllık Excel indirme hatası:", error);
    toast("Dosya indirilemedi: " + error.message);
  }
}

async function deleteAnnualExcelArchive(id) {
  try {
    const confirmed = confirm(
      "Bu yıllık Excel dosyasını arşivden ve depolama alanından silmek istediğinize emin misiniz?"
    );

    if (!confirmed) return;

    const { data: record, error: readError } = await supabase
      .from("excel_annual_archive")
      .select("storage_path, file_name")
      .eq("id", id)
      .single();

    if (readError) throw readError;

    // Önce depolamadaki Excel dosyasını sil
    const { error: storageError } = await supabase.storage
      .from("excel-annual-archive")
      .remove([record.storage_path]);

    if (storageError) throw storageError;

    // Ardından arşiv kaydını sil
    const { error: deleteError } = await supabase
      .from("excel_annual_archive")
      .delete()
      .eq("id", id);

    if (deleteError) throw deleteError;

    await loadAnnualExcelArchive();

    toast("Yıllık Excel dosyası silindi.");

  } catch (error) {
    console.error("Yıllık Excel silme hatası:", error);
    toast("Silme işlemi başarısız: " + error.message);
  }
}

// Yıllık arşiv silme butonu
document.addEventListener("click", event => {
  const button = event.target.closest("[data-annual-delete]");

  if (!button) return;

  deleteAnnualExcelArchive(button.dataset.annualDelete);
});

async function exportCSV() {
  try {
    if (!window.ExcelJS) {
      throw new Error("Excel kütüphanesi yüklenemedi. Sayfayı yenileyip tekrar deneyin.");
    }

    const y = Number($("reportYear").value || yearNow);
    const selectedMonth = $("reportMonth")?.value || "all";
    const selectedType = $("reportType")?.value || "all";

    const response = await fetch("./yenrows-bilanco-sablon.xlsx");

    if (!response.ok) {
      throw new Error("Excel şablonu bulunamadı. GitHub dosya adını kontrol edin.");
    }

    const buffer = await response.arrayBuffer();

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const summary = workbook.getWorksheet("Özet");

if (summary) {
  for (let r = 1; r <= 7; r++) {
    console.log("ÖZET SATIR " + r, summary.getRow(r).values);
  }
} else {
  console.log("Şablonda Özet sayfası bulunamadı. Diğer sayfalarla devam ediliyor.");
}

    const incomeSheet = workbook.getWorksheet("Aylık Gelir-Gider");
    const summarySheet = workbook.getWorksheet("Yıllık Özet");

    if (!incomeSheet || !summarySheet) {
      throw new Error("Excel şablonundaki sayfa isimleri bulunamadı.");
    }

    const allTransactions = yearTransactions(y).filter(t => {
      const date = t.date || "";

      const monthMatch =
        selectedMonth === "all" ||
        date.slice(5, 7) === selectedMonth;

      const typeMatch =
        selectedType === "all" ||
        t.type === selectedType;

      return monthMatch && typeMatch;
    });

    const monthNames = [
      "Ocak", "Şubat", "Mart", "Nisan",
      "Mayıs", "Haziran", "Temmuz", "Ağustos",
      "Eylül", "Ekim", "Kasım", "Aralık"
    ];

    const paymentMethods = [
      "Cari",
      "Nakit",
      "Kredi Kartı",
      "Banka",
      "Diğer"
    ];

    const months = monthNames.map((name, index) => ({
      name,
      number: String(index + 1).padStart(2, "0")
    }));

    

    // Seçilen ay dışındaki aylara veri yazılmaz.
    const activeMonths = months.filter(m =>
      selectedMonth === "all" ||
      m.number === selectedMonth
    );

    const normalize = value =>
      String(value || "").trim().toLocaleLowerCase("tr-TR");
    const excludedNames = new Set([
  ...monthNames.map(normalize),
  "AYLIK GELİR",
  "AYLIK GİDER",
  "TOPLAM GELİR",
  "TOPLAM GİDER",
  "GİDERLER",
  "GELİRLER",
  "AYLIK NET SONUÇ",
  "NET SONUÇ"
]);

const isValidCategory = name =>
  name && !excludedNames.has(normalize(name));

    const sum = list =>
      list.reduce((total, item) =>
        total + Number(item.amount || 0), 0
      );

    // Gelirleri ödeme yöntemine göre hesapla.
    const incomeValues = paymentMethods.map(method =>
      months.map(month => {
        if (
          selectedType === "expense" ||
          !activeMonths.some(m => m.number === month.number)
        ) return 0;

        return sum(allTransactions.filter(t =>
          t.type === "income" &&
          t.date?.slice(5, 7) === month.number &&
          normalize(t.payment_method) === normalize(method)
        ));
      })
    );

    // Gider kategorilerini otomatik al ve alfabetik sırala.
    const expenseCategories = [
      ...new Set([
        ...(CATEGORIES.expense || []),
        ...allTransactions
          .filter(t => t.type === "expense")
          .map(t => String(t.category || "").trim())
          .filter(Boolean)
      ])
    ].sort((a, b) => a.localeCompare(b, "tr"));

    const expenseValues = expenseCategories.map(category =>
      months.map(month => {
        if (
          selectedType === "income" ||
          !activeMonths.some(m => m.number === month.number)
        ) return 0;

        return sum(allTransactions.filter(t =>
          t.type === "expense" &&
          t.date?.slice(5, 7) === month.number &&
          normalize(t.category) === normalize(category)
        ));
      })
    );

    // Şablon satırlarının biçimlerini sakla.
    const copyStyle = (targetRow, sourceRow) => {
      const target = incomeSheet.getRow(targetRow);
      const source = incomeSheet.getRow(sourceRow);

      target.height = source.height;

      for (let col = 1; col <= 14; col++) {
        target.getCell(col).style = {
          ...source.getCell(col).style
        };
      }
    };

    const incomeStyle = 5;
    const totalStyle = 8;
    const sectionStyle = 9;
    const expenseStyle = 10;
    const expenseTotalStyle = 39;
    const netStyle = 40;

    // Eski örnek tutarları ve satır içeriklerini temizle.
    for (let row = 5; row <= 60; row++) {
      for (let col = 1; col <= 14; col++) {
        incomeSheet.getCell(row, col).value = null;
      }
    }
    

    // Gelir satırları: 5-9.
    paymentMethods.forEach((method, index) => {
      const row = 5 + index;
      copyStyle(row, incomeStyle);

      incomeSheet.getCell(row, 1).value = method;

      for (let m = 0; m < 12; m++) {
        incomeSheet.getCell(row, m + 2).value =
          incomeValues[index][m];
      }

      incomeSheet.getCell(row, 14).value =
        sum(incomeValues[index].map(amount => ({ amount })));
    });

    // Toplam gelir.
    const incomeTotalRow = 10;
    copyStyle(incomeTotalRow, totalStyle);

    incomeSheet.getCell(incomeTotalRow, 1).value = "TOPLAM GELİR";

    for (let m = 0; m < 12; m++) {
      const total = incomeValues.reduce(
        (value, row) => value + row[m], 0
      );

      incomeSheet.getCell(incomeTotalRow, m + 2).value = total;
    }

    incomeSheet.getCell(incomeTotalRow, 14).value =
      incomeValues.reduce((total, row) => total + sum(row.map(amount => ({ amount }))), 0);

    // Giderler bölümü.
    const expenseHeaderRow = 11;
    copyStyle(expenseHeaderRow, sectionStyle);
    incomeSheet.getCell(expenseHeaderRow, 1).value = "GİDERLER";

    const expenseStartRow = 12;

    expenseCategories.forEach((category, index) => {
      const row = expenseStartRow + index;
      copyStyle(row, expenseStyle);

      incomeSheet.getCell(row, 1).value = category;

      for (let m = 0; m < 12; m++) {
        incomeSheet.getCell(row, m + 2).value =
          expenseValues[index][m];
      }

      incomeSheet.getCell(row, 14).value =
        sum(expenseValues[index].map(amount => ({ amount })));
    });

    const expenseTotalRow = expenseStartRow + expenseCategories.length;
    const netRow = expenseTotalRow + 1;

    copyStyle(expenseTotalRow, expenseTotalStyle);
    copyStyle(netRow, netStyle);

    incomeSheet.getCell(expenseTotalRow, 1).value = "TOPLAM GİDER";
    incomeSheet.getCell(netRow, 1).value = "AYLIK NET SONUÇ";

    for (let m = 0; m < 12; m++) {
      const income = incomeValues.reduce(
        (value, row) => value + row[m], 0
      );

      const expense = expenseValues.reduce(
        (value, row) => value + row[m], 0
      );

      incomeSheet.getCell(expenseTotalRow, m + 2).value = expense;
      incomeSheet.getCell(netRow, m + 2).value = income - expense;
    }

    const yearlyIncome = incomeValues.reduce(
      (total, row) => total + sum(row.map(amount => ({ amount }))), 0
    );

    const yearlyExpense = expenseValues.reduce(
      (total, row) => total + sum(row.map(amount => ({ amount }))), 0
    );

    incomeSheet.getCell(expenseTotalRow, 14).value = yearlyExpense;
    incomeSheet.getCell(netRow, 14).value =
      yearlyIncome - yearlyExpense;

    // YILLIK ÖZET sayfası.
    summarySheet.getCell("B3").value = y;
    summarySheet.getCell("J3").value = y;

    const openingBalance = Number(settings?.opening_balance || 0);
    const assets = Number(settings?.assets || 0);
    const liabilities = Number(settings?.liabilities || 0);

    summarySheet.getCell("B5").value = yearlyIncome;
    summarySheet.getCell("B6").value = yearlyExpense;
    summarySheet.getCell("B7").value = yearlyIncome - yearlyExpense;
    summarySheet.getCell("B8").value = openingBalance;
    summarySheet.getCell("B9").value =
      openingBalance + yearlyIncome - yearlyExpense;
    summarySheet.getCell("B10").value = assets;
    summarySheet.getCell("B11").value = liabilities;
    summarySheet.getCell("B12").value = assets - liabilities;

    // Aylık özet tablosu.
    months.forEach((month, index) => {
      const row = 11 + index;

      const income = incomeValues.reduce(
        (value, values) => value + values[index], 0
      );

      const expense = expenseValues.reduce(
        (value, values) => value + values[index], 0
      );

      summarySheet.getCell(row, 4).value = month.name;
      summarySheet.getCell(row, 5).value = income;
      summarySheet.getCell(row, 6).value = expense;
      summarySheet.getCell(row, 7).value = income - expense;
    });

    // Cari hesapları uygulamadan aktar.
    for (let row = 5; row <= 23; row++) {
      summarySheet.getCell(row, 10).value = null;
      summarySheet.getCell(row, 11).value = null;
    }

    // Sadece aktif ve bakiyesi sıfır olmayan cariler
const customerList = (customers || []).filter(customer =>
  !customer.is_closed &&
  Number(customer.balance || 0) !== 0
);

// Eski cari listesini temizle
for (let row = 5; row <= 23; row++) {
 summarySheet.getCell(row, 9).value = null;
summarySheet.getCell(row, 10).value = null;
}

// 19 firmadan fazla varsa satır ekle
if (customerList.length > 19) {
  summarySheet.insertRows(
    24,
    Array(customerList.length - 19).fill([])
  );
}

// Firmaları ve borçlarını yaz
customerList.forEach((customer, index) => {
  const row = 5 + index;

  summarySheet.getCell(row, 9).value = customer.name || "";
summarySheet.getCell(row, 10).value =
  Number(customer.balance || 0);
});


 
 // Sistem toplamının ve eski toplamın satırlarını belirle
const customerTotalRow = 5 + customerList.length;
const oldTotalRow = 24 + Math.max(0, customerList.length - 19);

// Şablondaki toplam satırının biçimini sakla
const totalStyles = [9, 10].map(col => ({
  ...summarySheet.getCell(oldTotalRow, col).style
}));

// Sistem toplamını yaz
summarySheet.getCell(customerTotalRow, 9).value = "Toplam";
summarySheet.getCell(customerTotalRow, 10).value =
  customerList.reduce(
    (total, customer) =>
      total + Number(customer.balance || 0), 0
  );

// Şablonun orijinal toplam biçimini uygula
[9, 10].forEach((col, index) => {
  summarySheet.getCell(customerTotalRow, col).style =
    totalStyles[index];
});

// Cari toplamını yıl sonu karşılaştırmasına ekle
summarySheet.getCell("B14").value = {
  formula: `SUM(J${customerTotalRow},B9)`
};

// Eski toplam satırını temizle ve normal satır biçimine döndür
if (oldTotalRow !== customerTotalRow) {
  [9, 10].forEach(col => {
    const oldCell = summarySheet.getCell(oldTotalRow, col);
    oldCell.value = null;
    oldCell.style = {
      ...summarySheet.getCell(23, col).style
    };
  });
}

summarySheet.getCell(oldTotalRow, 9).value = null;
summarySheet.getCell(oldTotalRow, 10).value = null;
    workbook.calcProperties = {
      fullCalcOnLoad: true,
      forceFullCalc: true
    };

    const output = await workbook.xlsx.writeBuffer();

    const monthName = selectedMonth === "all"
      ? "tum-aylar"
      : monthNames[Number(selectedMonth) - 1].toLocaleLowerCase("tr-TR");

    const typeName = {
      all: "tum-hareketler",
      income: "gelirler",
      expense: "giderler"
    }[selectedType] || "tum-hareketler";

    const fileName =
      `yenrows-finans-${y}-${monthName}-${typeName}.xlsx`;

    

const excelBlob = new Blob([output], {
  type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
});

// Excel dosyasını sadece bilgisayara indir
download(excelBlob, fileName);

toast("Excel dosyanız indirildi.");
    
  } catch (error) {
    console.error("Excel aktarım hatası:", error);
    toast(error.message || "Excel oluşturulurken hata oluştu.");
  }
}



function download(blob,name){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();URL.revokeObjectURL(a.href)}
async function exportBackup(){const payload={exported_at:new Date().toISOString(),transactions,customers,settings};download(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}),`yenrows-yedek-${new Date().toISOString().slice(0,10)}.json`)}
async function importBackup(file){try{const data=JSON.parse(await file.text());if(!Array.isArray(data.transactions)||!Array.isArray(data.customers))throw Error("Yedek dosyası biçimi geçersiz.");if(!confirm("Yedekteki kayıtlar mevcut kayıtlarla birleştirilecek. Devam edilsin mi?"))return;for(const c of data.customers){const {error}=await supabase.from("customers").upsert({name:c.name,balance:c.balance||0,created_by:currentUser.id},{onConflict:"name"});if(error)throw error}for(const t of data.transactions){const {error}=await supabase.from("transactions").insert({type:t.type,date:t.date,category:t.category,payment_method:t.payment_method,amount:t.amount,description:t.description,created_by:currentUser.id});if(error)throw error}await loadAll();toast("Yedek içe aktarıldı")}catch(e){toast("Yedek yüklenemedi: "+e.message)}$("importJson").value=""}

async function loadCompanySettings(){
  const {data,error}=await supabase
    .from("company_settings")
    .select("*")
    .eq("id",1)
    .maybeSingle();

  if(error) throw error;

  const company=data||{};

  $("companyName").value=company.company_name||"";
  $("companyPhone").value=company.phone||"";
  $("companyEmail").value=company.email||"";
  $("companyAddress").value=company.address||"";
  $("companyTaxOffice").value=company.tax_office||"";
  $("companyTaxNumber").value=company.tax_number||"";
}

async function saveCompanySettings(e){
  e.preventDefault();

  const {error}=await supabase.rpc("owner_set_company_settings",{
    p_company_name:$("companyName").value.trim(),
    p_phone:$("companyPhone").value.trim(),
    p_email:$("companyEmail").value.trim(),
    p_address:$("companyAddress").value.trim(),
    p_tax_office:$("companyTaxOffice").value.trim(),
    p_tax_number:$("companyTaxNumber").value.trim()
  });

  if(error){
    $("companyMessage").textContent="Hata: "+error.message;
    return;
  }

  $("companyMessage").textContent="Şirket bilgileri kaydedildi.";
}

function analyzeMonthlyExcel(workbook, fileName) {

 

  const incomeSheet = workbook.getWorksheet("Aylık Gelir");
  const expenseSheet = workbook.getWorksheet("Aylık Giderler");
  const summarySheet = workbook.getWorksheet("Özet");
  

  if (!incomeSheet || !expenseSheet || !summarySheet) {
    throw new Error(
      "Excel sayfaları bulunamadı. Aylık Gelir, Aylık Giderler ve Özet sayfaları gerekli."
    );
  }

  const getMonth = () => {
    const monthNames = [
      "OCAK", "ŞUBAT", "MART", "NİSAN",
      "MAYIS", "HAZİRAN", "TEMMUZ", "AĞUSTOS",
      "EYLÜL", "EKİM", "KASIM", "ARALIK"
    ];

    for (const sheet of [summarySheet, incomeSheet, expenseSheet]) {
      for (let row = 1; row <= Math.min(sheet.rowCount, 5); row++) {
        for (let col = 1; col <= Math.min(sheet.columnCount, 5); col++) {
          const value = String(sheet.getCell(row, col).text || "")
            .trim()
            .toLocaleUpperCase("tr-TR");

          const month = monthNames.find(name => value.includes(name));
          if (month) return month;
        }
      }
    }

    return null;
  };

  const readItems = (sheet) => {
    const items = [];

    for (let row = 1; row <= sheet.rowCount; row++) {
      const name = String(sheet.getCell(row, 2).text || "").trim();
      const rawAmount = sheet.getCell(row, 3).value;

      if (!name || name.toLocaleLowerCase("tr-TR") === "öğe" ||
          name.toLocaleLowerCase("tr-TR") === "toplam") {
        continue;
      }

      const amount = Number(
        String(rawAmount ?? "").replace(",", ".")
      );

      if (Number.isFinite(amount)) {
        items.push({ name, amount });
      }
    }

    return items;
  };

  const readSummaryAmount = (row, col) => {
  const cell = summarySheet.getCell(row, col);

  const value =
    cell.value &&
    typeof cell.value === "object" &&
    "result" in cell.value
      ? cell.value.result
      : cell.value;

  const amount = Number(String(value ?? "").replace(",", "."));

  return Number.isFinite(amount) ? amount : 0;
};

  const income = readItems(incomeSheet);
  const expenses = readItems(expenseSheet);

  return {
    fileName,
    month: getMonth(),
    income,
    expenses,
    totalIncome: readSummaryAmount(6, 2),
    totalExpense: readSummaryAmount(6, 3),
    balance: readSummaryAmount(6, 4)
  };
}

function bind(){

  document.querySelectorAll(".nav-item").forEach(b=>{
    b.onclick=()=>go(b.dataset.page);
  });

  document.querySelectorAll("form").forEach(form => {
  form.querySelector("#txType")?.addEventListener(
    "change",
    updateTxMethodVisibility
  );
});
 document.querySelectorAll('input[name="txTypeChoice"]').forEach(input => {
  input.addEventListener("change", () => {
    const form = input.closest("form");
    const typeSelect = form?.querySelector("#txType");

    if (typeSelect) {
      typeSelect.value = input.value;
    }

    updateTxMethodVisibility();
  });
});

updateTxMethodVisibility();

function escapeExcelText(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function renderExcelPreview(data) {
  const panel = $("excelPreviewPanel");
  const content = $("excelPreviewContent");

  if (!panel || !content) return;

  const money = value =>
    Number(value || 0).toLocaleString("tr-TR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }) + " ₺";

  const renderRows = items => items.map(item => `
    <tr>
      <td>${escapeExcelText(item.name)}</td>
      <td style="text-align:right;">${money(item.amount)}</td>
    </tr>
  `).join("");

  content.innerHTML = `
    <h4>${escapeExcelText(data.fileName)}</h4>

    <p><strong>Ay:</strong> ${escapeExcelText(data.month || "Bulunamadı")}</p>
    <p><strong>Yıl:</strong> ${escapeExcelText(data.year || "Belirtilmedi")}</p>

    <div class="panel">
      <h4>Gelirler</h4>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Gelir Kalemi</th><th style="text-align:right;">Tutar</th></tr>
          </thead>
          <tbody>${renderRows(data.income)}</tbody>
        </table>
      </div>
      <div style="margin-top:12px; padding:12px; background:#fff3e8; border-radius:8px; text-align:right; color:#b94e0b; font-size:16px;">
  <strong>TOPLAM GELİR: ${money(data.totalIncome)}</strong>
</div>
    </div>

    <div class="panel">
      <h4>Giderler</h4>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Gider Kalemi</th><th style="text-align:right;">Tutar</th></tr>
          </thead>
          <tbody>${renderRows(data.expenses)}</tbody>
        </table>
      </div>
      <div style="margin-top:12px; padding:12px; background:#fff3e8; border-radius:8px; text-align:right; color:#b94e0b; font-size:16px;">
  <strong>TOPLAM GİDER: ${money(data.totalExpense)}</strong>
</div>
    </div>

    <div class="panel">
      <h4>Excel Özeti</h4>
      <p><strong>Bakiye: ${money(data.balance)}</strong></p>
    </div>

<div style="margin-top:18px; text-align:right;">
  <button type="button" class="primary" id="saveExcelArchiveBtn">
    Bu Ayı Arşive Kaydet
  </button>
</div>

    <p class="muted">
      Bu bilgiler yalnızca önizlemedir. Henüz hiçbir veri kaydedilmedi.
    </p>
  `;

  panel.style.display = "block";

  const saveButton = $("saveExcelArchiveBtn");

if (saveButton) {
  saveButton.onclick = async () => {
    if (!currentUser?.id) {
      alert("Oturum bilgisi bulunamadı. Tekrar giriş yapın.");
      return;
    }

    if (!data.year || !data.month) {
      alert("Yıl veya ay bilgisi eksik.");
      return;
    }

    saveButton.disabled = true;

    try {
      const { error } = await supabase
        .from("excel_monthly_archive")
        .insert({
          year: Number(data.year),
          month: data.month,
          file_name: data.fileName,
          income: data.income,
          expenses: data.expenses,
          total_income: Number(data.totalIncome || 0),
          total_expense: Number(data.totalExpense || 0),
          balance: Number(data.balance || 0),
          created_by: currentUser.id
        });

      if (error) {
        if (error.code === "23505") {
          throw new Error("Bu yıl ve aya ait Excel zaten arşivde kayıtlı.");
        }

        throw error;
      }

      saveButton.textContent = "Arşive Kaydedildi";
      alert(data.month + " " + data.year + " arşive kaydedildi.");

    } catch (error) {
      console.error("Excel arşiv kayıt hatası:", error);
      alert("Kayıt yapılamadı: " + error.message);
      saveButton.disabled = false;
    }
  };
}

}
async function loadExcelArchive() {
  const list = $("excelImportList");
  if (!list) return;

  list.innerHTML = '<p class="muted">Arşiv yükleniyor...</p>';

  const { data, error } = await supabase
    .from("excel_monthly_archive")
    .select("*")
    .order("year", { ascending: false });

  if (error) {
    console.error("Arşiv yükleme hatası:", error);
    list.innerHTML = '<p class="muted">Arşiv yüklenemedi.</p>';
    return;
  }

  if (!data || data.length === 0) {
    list.innerHTML = '<p class="muted">Henüz arşiv kaydı bulunmuyor.</p>';
    return;
  }

  const money = value =>
    Number(value || 0).toLocaleString("tr-TR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }) + " ₺";

 list.innerHTML = `
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Yıl</th>
          <th>Ay</th>
          <th>Dosya</th>
          <th>Toplam Gelir</th>
          <th>Toplam Gider</th>
          <th>Bakiye</th>
          <th>İçerik</th>
        </tr>
      </thead>
      <tbody>
        ${data.map(item => `
          <tr>
            <td>${item.year}</td>
            <td>${escapeExcelText(item.month)}</td>
            <td>${escapeExcelText(item.file_name)}</td>
            <td>${money(item.total_income)}</td>
            <td>${money(item.total_expense)}</td>
            <td style="color:${Number(item.balance) > 0 ? '#21945b' : Number(item.balance) < 0 ? '#dc3545' : '#183653'} !important; font-weight:850;">
  ${money(item.balance)}
</td>
            <td>
              <button
                type="button"
                class="primary"
                data-excel-detail="${item.id}">
                İçeriği Gör
              </button>
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
    </div>
`;
}

  
async function exportMonthlyArchiveRange() {
  try {
    if (!window.ExcelJS) {
      throw new Error("Excel kütüphanesi yüklenemedi.");
    }

    const year = Number($("yenrowsRangeYear")?.value);
    const startMonth = Number($("yenrowsRangeStart")?.value);
    const endMonth = Number($("yenrowsRangeEnd")?.value);

    if (!year || startMonth > endMonth) {
      throw new Error("Yıl veya ay aralığı geçersiz.");
    }

    const monthNames = [
      "Ocak", "Şubat", "Mart", "Nisan",
      "Mayıs", "Haziran", "Temmuz", "Ağustos",
      "Eylül", "Ekim", "Kasım", "Aralık"
    ];

    const normalize = value =>
      String(value || "").trim().toLocaleUpperCase("tr-TR");

    const monthIndex = value =>
      monthNames.findIndex(name => normalize(name) === normalize(value));

    // Seçilen yılın aylık arşiv kayıtlarını getir.
    const { data, error } = await supabase
      .from("excel_monthly_archive")
      .select("*")
      .eq("year", year);

    if (error) throw error;

    const selectedRecords = (data || []).filter(item => {
      const index = monthIndex(item.month);
      return index >= startMonth && index <= endMonth;
    });

    if (!selectedRecords.length) {
      throw new Error("Seçtiğin tarih aralığında arşiv kaydı bulunamadı.");
    }

    selectedRecords.sort(
      (a, b) => monthIndex(a.month) - monthIndex(b.month)
    );

    // Mevcut Yenrows Excel şablonunu aç.
    const response = await fetch("./yenrows-bilanco-sablon.xlsx");

    if (!response.ok) {
      throw new Error("Yenrows Excel şablonu bulunamadı.");
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await response.arrayBuffer());

    const incomeSheet = workbook.getWorksheet("Aylık Gelir-Gider");
    const summarySheet = workbook.getWorksheet("Yıllık Özet");

    if (!incomeSheet || !summarySheet) {
      throw new Error("Excel şablonunun gerekli sayfaları bulunamadı.");
    }

    // Arşivdeki gelir ve gider kalemlerini aylara göre birleştir.
    const incomeMap = new Map();
    const expenseMap = new Map();

    
const cleanCategoryName = value => {
  let name = String(value || "")
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim();

  // Kesin yazım hatalarını düzelt.
  const corrections = [
    [/\bhusur\b/giu, "Huzur"],
    [/\bkomisayon\b/giu, "Komisyon"],
    [/\bkiredi\b/giu, "Kredi"],
    [/\bkatmadeğer\b/giu, "Katma Değer"],
    [/\bcihazi\b/giu, "cihazı"]
  ];

  corrections.forEach(([pattern, replacement]) => {
    name = name.replace(pattern, replacement);
  });

  // Parantez ve noktalama çevresindeki gereksiz boşlukları düzenle.
  name = name
    .replace(/\s*\(\s*/g, " (")
    .replace(/\s*\)\s*/g, ") ")
    .replace(/\s+/g, " ")
    .trim();

  return name;
};

const categoryKey = value =>
  cleanCategoryName(value).toLocaleLowerCase("tr-TR");


    const monthlyTotals = Array.from({ length: 12 }, () => ({
      income: 0,
      expense: 0
    }));

    const excludedArchiveNames = new Set([
  ...monthNames.map(normalize),
  "AYLIK GELİR",
  "AYLIK GİDER",
  "TOPLAM GELİR",
  "TOPLAM GİDER",
  "GELİRLER",
  "GİDERLER",
  "AYLIK NET SONUÇ",
  "NET SONUÇ"
].map(normalize));

    selectedRecords.forEach(item => {
      const m = monthIndex(item.month);
      if (m < 0) return;

      monthlyTotals[m].income = Number(item.total_income || 0);
      monthlyTotals[m].expense = Number(item.total_expense || 0);

      (Array.isArray(item.income) ? item.income : []).forEach(entry => {
        const name = String(entry.name || "").trim();
        if (!name || excludedArchiveNames.has(normalize(name))) return;

        const cleanName = cleanCategoryName(name);
const key = categoryKey(name);

if (!incomeMap.has(key)) {
  incomeMap.set(key, {
    name: cleanName,
    values: Array(12).fill(0)
  });
}

incomeMap.get(key).values[m] += Number(entry.amount || 0);
      });

      (Array.isArray(item.expenses) ? item.expenses : []).forEach(entry => {
        const name = String(entry.name || "").trim();
        if (!name || excludedArchiveNames.has(normalize(name))) return;

        const cleanName = cleanCategoryName(name);
const key = categoryKey(name);

if (!expenseMap.has(key)) {
  expenseMap.set(key, {
    name: cleanName,
    values: Array(12).fill(0)
  });
}

expenseMap.get(key).values[m] += Number(entry.amount || 0);
      });
    });

    const incomeItems = [...incomeMap.values()]
  .map(item => [item.name, item.values])
  .sort((a, b) => a[0].localeCompare(b[0], "tr"));

const expenseItems = [...expenseMap.values()]
  .map(item => [item.name, item.values])
  .sort((a, b) => a[0].localeCompare(b[0], "tr"));
    
    // Şablondaki satır biçimlerini koru.
    const styleSources = {
      income: incomeSheet.getRow(5),
      total: incomeSheet.getRow(8),
      section: incomeSheet.getRow(9),
      expense: incomeSheet.getRow(10),
      expenseTotal: incomeSheet.getRow(39),
      net: incomeSheet.getRow(40)
    };

    const savedStyles = {};

    Object.keys(styleSources).forEach(key => {
      savedStyles[key] = {
        height: styleSources[key].height,
        cells: Array.from({ length: 14 }, (_, i) => ({
          ...styleSources[key].getCell(i + 1).style
        }))
      };
    });

    const applyStyle = (rowNumber, styleName) => {
      const row = incomeSheet.getRow(rowNumber);
      const saved = savedStyles[styleName];

      row.height = saved.height;

      saved.cells.forEach((style, index) => {
        row.getCell(index + 1).style = { ...style };
      });
    };

    // Eski örnek verileri temizle.
    for (let row = 5; row <= Math.max(60, incomeSheet.rowCount); row++) {
      for (let col = 1; col <= 14; col++) {
        incomeSheet.getCell(row, col).value = null;
      }
    }

    // GELİRLER
    const incomeStart = 5;

    incomeItems.forEach(([name, values], index) => {
      const row = incomeStart + index;
      applyStyle(row, "income");

      incomeSheet.getCell(row, 1).value = name;

     values.forEach((amount, m) => {
        incomeSheet.getCell(row, m + 2).value = amount;
      });

      incomeSheet.getCell(row, 14).value =
        values.reduce((a, b) => a + b, 0);
    });

    const incomeTotalRow = incomeStart + incomeItems.length;
    applyStyle(incomeTotalRow, "total");

    incomeSheet.getCell(incomeTotalRow, 1).value = "TOPLAM GELİR";

    for (let m = 0; m < 12; m++) {
      const total = incomeItems.reduce(
        (sum, item) => sum + item[1][m], 0
      );
      incomeSheet.getCell(incomeTotalRow, m + 2).value = total;
    }

    incomeSheet.getCell(incomeTotalRow, 14).value =
      incomeItems.reduce(
        (sum, item) => sum + item[1].reduce((a, b) => a + b, 0), 0
      );

    // GİDERLER
    const sectionRow = incomeTotalRow + 1;
    applyStyle(sectionRow, "section");
    incomeSheet.getCell(sectionRow, 1).value = "GİDERLER";

    const expenseStart = sectionRow + 1;

    expenseItems.forEach(([name, values], index) => {
      const row = expenseStart + index;
      applyStyle(row, "expense");

      incomeSheet.getCell(row, 1).value = name;

      values.forEach((amount, m) => {
        incomeSheet.getCell(row, m + 2).value = amount;
      });

      incomeSheet.getCell(row, 14).value =
        values.reduce((a, b) => a + b, 0);
    });

    const expenseTotalRow = expenseStart + expenseItems.length;
    const netRow = expenseTotalRow + 1;

    applyStyle(expenseTotalRow, "expenseTotal");
    applyStyle(netRow, "net");

    incomeSheet.getCell(expenseTotalRow, 1).value = "TOPLAM GİDER";
    incomeSheet.getCell(netRow, 1).value = "AYLIK NET SONUÇ";

    for (let m = 0; m < 12; m++) {
      const income = incomeItems.reduce(
        (sum, item) => sum + item[1][m], 0
      );

      const expense = expenseItems.reduce(
        (sum, item) => sum + item[1][m], 0
      );

      incomeSheet.getCell(expenseTotalRow, m + 2).value = expense;
      incomeSheet.getCell(netRow, m + 2).value = income - expense;
    }

    const totalIncome = monthlyTotals.reduce(
      (sum, item) => sum + item.income, 0
    );

    const totalExpense = monthlyTotals.reduce(
      (sum, item) => sum + item.expense, 0
    );

    incomeSheet.getCell(expenseTotalRow, 14).value = totalExpense;
    incomeSheet.getCell(netRow, 14).value = totalIncome - totalExpense;

    // YILLIK ÖZET SAYFASI
    summarySheet.getCell("B3").value = year;
    summarySheet.getCell("J3").value = year;

    const openingBalance = Number(settings?.opening_balance || 0);
    const assets = Number(settings?.assets || 0);
    const liabilities = Number(settings?.liabilities || 0);

    summarySheet.getCell("B5").value = totalIncome;
    summarySheet.getCell("B6").value = totalExpense;
    summarySheet.getCell("B7").value = totalIncome - totalExpense;
    summarySheet.getCell("B8").value = openingBalance;
    summarySheet.getCell("B9").value =
      openingBalance + totalIncome - totalExpense;
    summarySheet.getCell("B10").value = assets;
    summarySheet.getCell("B11").value = liabilities;
    summarySheet.getCell("B12").value = assets - liabilities;

    monthNames.forEach((name, index) => {
      const row = 11 + index;
      const active = index >= startMonth && index <= endMonth;

      const income = active ? monthlyTotals[index].income : 0;
      const expense = active ? monthlyTotals[index].expense : 0;

      summarySheet.getCell(row, 4).value = name;
      summarySheet.getCell(row, 5).value = income;
      summarySheet.getCell(row, 6).value = expense;
      summarySheet.getCell(row, 7).value = income - expense;
    });

    workbook.calcProperties = {
      fullCalcOnLoad: true,
      forceFullCalc: true
    };

    const output = await workbook.xlsx.writeBuffer();

    const fileName =
      `yenrows-arsiv-${year}-${monthNames[startMonth]}-${monthNames[endMonth]}.xlsx`;

    download(
      new Blob([output], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      }),
      fileName
    );

    toast("Aylık arşiv Excel dosyanız indirildi.");

  } catch (error) {
    console.error("Aylık arşiv birleştirme hatası:", error);
    toast(error.message || "Excel oluşturulamadı.");
  }
}

window.exportMonthlyArchiveRange = exportMonthlyArchiveRange;
  
// TARİH ARALIĞI EXCEL İNDİRME BUTONU
document.addEventListener("click", function(event) {
  const button = event.target.closest("#yenrowsRangeDownload");
  if (!button) return;

  exportMonthlyArchiveRange();
});

async function openExcelArchiveDetail(id) {
  const { data, error } = await supabase
    .from("excel_monthly_archive")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !data) {
    console.error("Excel detay yükleme hatası:", error);
    alert("Excel içeriği yüklenemedi.");
    return;
  }

  const money = value =>
    Number(value || 0).toLocaleString("tr-TR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }) + " ₺";

  const safeText = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  const renderRows = items => {
    if (!Array.isArray(items) || items.length === 0) {
      return '<tr><td colspan="2">Kayıt bulunamadı.</td></tr>';
    }

    return items.map(item => `
      <tr>
        <td>${safeText(item.name)}</td>
        <td style="text-align:right; white-space:nowrap;">
          ${money(item.amount)}
        </td>
      </tr>
    `).join("");
  };

  let dialog = document.getElementById("excelArchiveDetailDialog");

  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "excelArchiveDetailDialog";
    dialog.className = "app-dialog";
    document.body.appendChild(dialog);
  }

  dialog.innerHTML = `
    <div class="dialog-header">
      <h3>${safeText(data.month)} ${data.year} - Excel İçeriği</h3>
      <button type="button" data-excel-detail-close>✕</button>
    </div>

    <p class="muted">${safeText(data.file_name)}</p>

    <div class="yenrows-vertical-layout">

      <div class="yenrows-vertical-menu">
        <button type="button"
                data-section="income"
                class="active">
          <span>↗</span>
          <strong>GELİRLER</strong>
          <small>Gelir kalemleri</small>
        </button>

        <button type="button" data-section="expense">
          <span>↘</span>
          <strong>GİDERLER</strong>
          <small>Gider kalemleri</small>
        </button>
      </div>

      <div class="yenrows-vertical-content">

        <div class="yenrows-vertical-section">
          <h4>Gelir Kalemleri</h4>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Açıklama</th>
                  <th style="text-align:right;">Tutar</th>
                </tr>
              </thead>
              <tbody>${renderRows(data.income)}</tbody>
            </table>
          </div>
        </div>

        <div class="yenrows-vertical-section" hidden>
          <h4>Gider Kalemleri</h4>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Açıklama</th>
                  <th style="text-align:right;">Tutar</th>
                </tr>
              </thead>
              <tbody>${renderRows(data.expenses)}</tbody>
            </table>
          </div>
        </div>

      </div>
    </div>

    <div class="yenrows-archive-totals">
  <p>Toplam Gelir: <strong>${money(data.total_income)}</strong></p>
  <p>Toplam Gider: <strong>${money(data.total_expense)}</strong></p>
  <p>Bakiye: <strong class="${Number(data.balance) >= 0 ? 'yenrows-positive' : 'yenrows-negative'}">${money(data.balance)}</strong></p>
</div>

    <div style="text-align:right; margin-top:16px;">
      <button type="button" class="primary" data-excel-detail-close>
        Kapat
      </button>
    </div>
  `;

  if (!document.getElementById("yenrows-vertical-style")) {
    const style = document.createElement("style");
    style.id = "yenrows-vertical-style";

    style.textContent = `
      #excelArchiveDetailDialog .yenrows-vertical-layout {
        display: grid;
        grid-template-columns: 155px minmax(0, 1fr);
        gap: 16px;
        margin: 22px 0;
        align-items: start;
      }

      #excelArchiveDetailDialog .yenrows-vertical-menu {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      #excelArchiveDetailDialog .yenrows-vertical-menu button {
        width: 100%;
        min-height: 100px;
        padding: 14px 8px;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        background: #f5f7fa;
        color: #183653;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 7px;
        cursor: pointer;
        white-space: normal;
        text-align: center;
      }

      #excelArchiveDetailDialog .yenrows-vertical-menu button span {
        font-size: 24px;
      }

      #excelArchiveDetailDialog .yenrows-vertical-menu button strong {
        font-size: 15px;
        line-height: 1.4;
      }

      #excelArchiveDetailDialog .yenrows-vertical-menu button small {
        font-size: 11px;
        line-height: 1.4;
      }

      #excelArchiveDetailDialog .yenrows-vertical-menu button.active {
        background: linear-gradient(135deg,#f58a36,#df5c12);
        color: white;
        border-color: #df5c12;
        box-shadow: 0 5px 14px rgba(223,92,18,.2);
      }

      #excelArchiveDetailDialog .yenrows-vertical-content {
        min-width: 0;
        padding: 15px;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        background: white;
      }

      #excelArchiveDetailDialog .yenrows-vertical-content h4 {
        margin-top: 0;
      }

      #excelArchiveDetailDialog .yenrows-vertical-content .table-wrap {
        max-height: 390px;
        overflow: auto;
      }

      
#excelArchiveDetailDialog .yenrows-archive-totals {
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr));
  gap: 12px;
  padding: 0;
  margin-top: 22px;
  background: transparent;
}

#excelArchiveDetailDialog .yenrows-archive-totals p {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 10px;
  min-width: 0;
  min-height: 105px;
  margin: 0;
  padding: 16px;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  background: white;
  color: #64748b;
  font-size: 12px;
  font-weight: 700;
  box-shadow: 0 4px 14px rgba(16,36,58,.06);
}

#excelArchiveDetailDialog .yenrows-archive-totals p:nth-child(1) {
  border-top: 4px solid #21945b;
}

#excelArchiveDetailDialog .yenrows-archive-totals p:nth-child(2) {
  border-top: 4px solid #e87535;
}

#excelArchiveDetailDialog .yenrows-archive-totals p:nth-child(3) {
  border-top: 4px solid #326db3;
}


#excelArchiveDetailDialog .yenrows-archive-totals p:nth-child(1) strong {
  color: #21945b !important;
}

#excelArchiveDetailDialog .yenrows-archive-totals p:nth-child(2) strong {
  color: #dc3545 !important;
}

#excelArchiveDetailDialog .yenrows-positive {
  color: #21945b !important;
}

#excelArchiveDetailDialog .yenrows-negative {
  color: #dc3545 !important;
}


#excelArchiveDetailDialog .yenrows-archive-totals strong {
  color: #183653;
  font-size: 19px;
  overflow-wrap: anywhere;
}

#excelArchiveDetailDialog .yenrows-archive-totals p:nth-child(1) strong {
  color: #21945b;
}

#excelArchiveDetailDialog .yenrows-archive-totals p:nth-child(2) strong {
  color: #dc3545;
}


@media(max-width:560px) {
  #excelArchiveDetailDialog .yenrows-archive-totals {
    grid-template-columns: 1fr;
  }
}


      @media(max-width:560px) {
        #excelArchiveDetailDialog .yenrows-vertical-layout {
          grid-template-columns: 112px minmax(0,1fr);
          gap: 8px;
        }

        #excelArchiveDetailDialog .yenrows-vertical-menu button strong {
          font-size: 13px;
        }

        #excelArchiveDetailDialog .yenrows-vertical-content {
          padding: 8px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  const sections = dialog.querySelectorAll(".yenrows-vertical-section");
  const tabButtons = dialog.querySelectorAll(".yenrows-vertical-menu button");

  tabButtons.forEach(button => {
    button.addEventListener("click", () => {
      const selectedIndex = button.dataset.section === "income" ? 0 : 1;

      sections.forEach((section, index) => {
        section.hidden = index !== selectedIndex;
      });

      tabButtons.forEach(tab => {
        tab.classList.toggle("active", tab === button);
      });
    });
  });

  dialog.querySelectorAll("[data-excel-detail-close]").forEach(button => {
    button.addEventListener("click", () => dialog.close());
  });

  if (!dialog.open) {
    dialog.showModal();
  }
}


window.loadExcelArchive = loadExcelArchive;

// Excel arşiv detayını açma
document.addEventListener("click", function(event) {
  const button = event.target.closest("[data-excel-detail]");
  if (!button) return;

  const itemId = button.dataset.excelDetail;
  openExcelArchiveDetail(itemId);
});

// Aylık ve yıllık arşiv kartları
document.addEventListener("click", function(event) {
  const monthly = event.target.closest("#yenrowsMonthlyArchiveBtn");
  const annual = event.target.closest("#yenrowsAnnualArchiveBtn");

  const monthlyContent = document.getElementById("yenrowsFinalMonthlyContent");
  const annualContent = document.getElementById("yenrowsFinalAnnualContent");

  if (!monthlyContent || !annualContent) return;

  if (monthly) {
    monthlyContent.style.display = "";
    annualContent.style.display = "none";
  }

  if (annual) {
  monthlyContent.style.display = "none";
  annualContent.style.display = "";
  loadAnnualExcelArchive();
}
});

// Yıllık Excel arşivinden dosya indirme
document.addEventListener("click", function(event) {
  const button = event.target.closest("[data-annual-download]");
  if (!button) return;

  const id = button.dataset.annualDownload;
  downloadAnnualExcelArchive(id);
});

const readExcelFiles = async (files, uploadType) => {
  if (!window.ExcelJS) {
    alert("Excel kütüphanesi yüklenemedi.");
    return;
  }

  if (!files || !files.length) return;

  let successCount = 0;

  for (const file of files) {
    const workbook = new ExcelJS.Workbook();

    try {
      const buffer = await file.arrayBuffer();
      await workbook.xlsx.load(buffer);

      console.log("Yükleme türü:", uploadType);
      console.log("Dosya:", file.name);
      console.log("Dosya boyutu:", file.size);
      console.log("Excel sayfaları:");

      workbook.worksheets.forEach(sheet => {
        console.log(
          sheet.name,
          "Satır:", sheet.rowCount,
          "Sütun:", sheet.columnCount
        );
      });

      if (uploadType === "Aylık") {
        const analysis = analyzeMonthlyExcel(workbook, file.name);

analysis.year = Number($("excelImportYear")?.value || new Date().getFullYear());
        console.log("Excel analiz sonucu:", analysis);
        console.log("TOPLAM GELİR:", analysis.totalIncome);
console.log("TOPLAM GİDER:", analysis.totalExpense);
console.log("BAKİYE:", analysis.balance);
        renderExcelPreview(analysis);
      } else {
        console.log("Yıllık dosya okundu. Yıllık analiz sonraki aşamada eklenecek.");
      }

      successCount++;

    } catch (error) {
      console.error("Excel okuma hatası:", file.name, error);
      alert(file.name + " okunamadı: " + error.message);
    }
  }

  alert(
    successCount + " / " + files.length +
    " Excel dosyası başarıyla okundu."
  );
};

// Aylık dosyalar
$("excelImportFile")?.addEventListener("change", async (event) => {
  await readExcelFiles(event.target.files, "Aylık");
  event.target.value = "";
});


// Yıllık Excel dosyasını oku ve tutarlarıyla arşive kaydet
$("excelImportAnnualFile")?.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];

  if (!file) return;

  try {
    const match = file.name.match(/20\d{2}/);

    if (!match) {
      throw new Error("Dosya adında 2026 gibi bir yıl bulunamadı.");
    }

    const year = Number(match[0]);

    if (!window.ExcelJS) {
      throw new Error("Excel kütüphanesi yüklenemedi.");
    }

    // Excel dosyasını oku
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer());

    // Yıllık özet sayfasını bul
    const sheet = workbook.getWorksheet("Yıllık Özet");

    if (!sheet) {
      throw new Error("Yıllık Özet sayfası bulunamadı.");
    }

    // Excel hücrelerinden tutarları oku
    const getAmount = (cell) => {
      const value = cell.value;

      if (value && typeof value === "object" && "result" in value) {
        return Number(value.result || 0);
      }

      return Number(value || 0);
    };

    const totalIncome = getAmount(sheet.getCell("B5"));
    const totalExpense = getAmount(sheet.getCell("B6"));
    const netBalance = getAmount(sheet.getCell("B7"));

    console.log("ARŞİVE KAYDEDİLECEK GELİR:", totalIncome);
    console.log("ARŞİVE KAYDEDİLECEK GİDER:", totalExpense);
    console.log("ARŞİVE KAYDEDİLECEK NET:", netBalance);

  // Yıllık Excel dosyasını Supabase arşivine kaydet
await saveAnnualExcelArchive(
  file,
  file.name,
  year,
  "all",
  "all",
  {
    totalIncome,
    totalExpense,
    netBalance
  }
);

// Arşiv listesini yenile
await loadAnnualExcelArchive();

toast(year + " yıllık Excel dosyası arşive kaydedildi.");
  } catch (error) {
    console.error("Yıllık Excel aktarım hatası:", error);
    alert("Aktarım başarısız: " + error.message);

  } finally {
    event.target.value = "";
  }
});




  
  document.querySelectorAll("[data-goto]").forEach(b=>{
    b.onclick=()=>go(b.dataset.goto);
  });

  $("logoutBtn").onclick=async()=>{
    await supabase.auth.signOut();
    currentUser=null;
    showLogin();
  };

  $("loginForm").onsubmit=async e=>{
    e.preventDefault();
    setMessage("loginMessage","Giriş yapılıyor…");

    const {data,error}=await supabase.auth.signInWithPassword({
      email:$("email").value,
      password:$("password").value
    });

    if(error){
      return setMessage("loginMessage","Giriş başarısız. Bilgileri kontrol edin.","error");
    }

    currentUser=data.user;

    try{
      await Promise.all([
  loadCategories(),
  loadAll()
]);
      showApp();
    }catch(err){
      setMessage("loginMessage","Veriler yüklenemedi: "+err.message,"error");
    }
  };

  $("companySettingsBtn").onclick=async()=>{
    try{
      await loadCompanySettings();
      $("companyMessage").textContent="";
      $("companyDialog").showModal();
    }catch(error){
      toast("Şirket bilgileri yüklenemedi: "+error.message);
    }
  };

  $("companyForm").onsubmit=saveCompanySettings;

  $("forgotPassword").onclick=async e=>{
    e.preventDefault();

    const email=$("email").value.trim();

    if(!email){
      setMessage("loginMessage","Önce e-posta adresini yaz.","error");
      return;
    }

    try{
      setMessage("loginMessage","İstek gönderiliyor...");

      const {error}=await supabase.auth.resetPasswordForEmail(email,{
        redirectTo:"https://yenrows.github.io/yenrows-finans-takip/"
      });

      if(error) throw error;

      setMessage("loginMessage","Şifre sıfırlama e-postası gönderildi.","success");
    }catch(error){
      setMessage("loginMessage","Hata: "+error.message,"error");
    }
  };

  $("saveNewPassword").onclick=async()=>{
    const password=$("newPassword").value;

    if(password.length<8){
      $("resetMessage").textContent="Şifre en az 8 karakter olmalı.";
      return;
    }

    const {error}=await supabase.auth.updateUser({
      password:password
    });

    if(error){
      $("resetMessage").textContent="Hata: "+error.message;
      return;
    }

    $("resetMessage").textContent="Şifreniz güncellendi.";
    showLogin();
  };

  // Yeni finans kaydı
  $("addTransactionBtn").onclick=openNewTransaction;
  $("quickAddBtn").onclick=openNewTransaction;

  // Finans kaydını kaydet
  $("transactionForm").onsubmit=saveTransaction;
$("txCategorySearch").addEventListener("input", renderTxCategoryCards);
  // Gelir / gider türü değişince kategorileri yenile
 
$("txType").onchange = () => {
  fillCategories($("txType").value);
};

document.querySelectorAll('input[name="txTypeChoice"]').forEach(input => {
  input.onchange = () => {
    if (!input.checked) return;

    $("txType").value = input.value;
    $("txType").dispatchEvent(new Event("change"));
  };
});


  // Yeni cari ekleme
  $("addCustomerBtn").onclick=()=>{
    $("customerForm").reset();
    $("customerDialog").showModal();
  };

  
$("customerForm").onsubmit = addCustomer;
$("customerMovementForm").onsubmit = saveCustomerMovement;

  // Yıl ve filtreler
  $("dashboardYear").onchange=async()=>{
    const {data,error}=await supabase
      .from("year_settings")
      .select("*")
      .eq("year",activeYear())
      .maybeSingle();

    if(error){
      toast(error.message);
      return;
    }

    settings=data||{
      year:activeYear(),
      opening_balance:0,
      assets:0,
      liabilities:0
    };

    renderDashboard();
  };

 $("reportYear").onchange = renderReports;
$("reportMonth").onchange = renderReports;
$("reportType").onchange = renderReports;

$("filterYear").onchange = renderTransactions;
$("filterMonth").onchange = renderTransactions;
$("filterType").onchange = renderTransactions;
$("filterSearch").oninput = renderTransactions;
  // Finansal hareketler sekmeleri
document.querySelectorAll("[data-transaction-filter]").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll("[data-transaction-filter]").forEach(tab => {
      tab.classList.remove("active");
    });

    btn.classList.add("active");

    $("filterType").value = btn.dataset.transactionFilter;
    renderTransactions();
  };
});

  // Pencereleri kapat
  document.querySelectorAll("[data-close]").forEach(b=>{
    b.onclick=()=>{
      const dialog=$(b.dataset.close);
      if(dialog) dialog.close();
    };
  });

  // Rapor ve yedekleme
  $("csvBtn").onclick=exportCSV;
  $("printBtn").onclick=()=>window.print();
  $("exportJsonBtn").onclick=exportBackup;

  $("importJson").onchange=e=>{
    if(e.target.files[0]){
      importBackup(e.target.files[0]);
    }
  };

  // Düzenleme ve silme işlemleri
  document.addEventListener("click",e=>{

    const edit=e.target.closest("[data-edit]");
    if(edit){
      editTransaction(edit.dataset.edit);
    }

    const del=e.target.closest("[data-delete]");
    if(del){
      deleteTransaction(del.dataset.delete);
    }

    const detail = e.target.closest("[data-customer-detail]");

if (detail) {
  openCustomerDetail(detail.dataset.customerDetail);
}

});

}

async function start(){
  
  console.log("KONTROL 2: CONFIG", SUPABASE_URL, SUPABASE_ANON_KEY?.length, validConfig());
  if(!validConfig()){
    showLogin("Kurulum tamamlanmadı. README dosyasındaki Supabase ayarlarını uygulayın.");
    return;
  }

  supabase=createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
  window.supabase = supabase;
  initYears();
  bind();

  let recoveryMode=false;

  supabase.auth.onAuthStateChange((event,session)=>{
    if(event==="PASSWORD_RECOVERY"){
      recoveryMode=true;
      showResetPassword();
    }
  });

  const {data:{session}}=await supabase.auth.getSession();

  if(session && !recoveryMode){
    currentUser=session.user;

    try{
      await Promise.all([
        loadCategories(),
        loadAll()
      ]);

      showApp();

    }catch(e){
      showLogin("Veriler yüklenemedi. Veri tabanı kurulumunu kontrol edin.");
    }

  } else if(!recoveryMode) {
    showLogin();
  }
}
  
console.log("KONTROL A: START ÇAĞRISI BAŞLIYOR");

start()
  .then(() => console.log("KONTROL B: START TAMAMLANDI"))
  .catch(error => console.error("START HATASI:", error));

console.log("KONTROL C: START ÇAĞRISI YAPILDI");
  
// Sayfa açılışında oturum yoksa giriş ekranını göster
window.addEventListener("DOMContentLoaded", () => {
  const login = document.getElementById("loginView");
  const app = document.getElementById("appView");

  if (
    login &&
    app &&
    login.classList.contains("hidden") &&
    app.classList.contains("hidden")
  ) {
    login.classList.remove("hidden");
  }
});

/* =====================================================
   YENROWS - KATEGORİ VE KULLANICI YÖNETİMİ
   Bu kodu mevcut app.js dosyasının en altına ekleyin.
===================================================== */

const ADMIN_PERMISSIONS = [
  ["transactions_view", "Gelir / gider kayıtlarını görüntüleme"],
  ["transactions_add", "Gelir / gider kaydı ekleme"],
  ["transactions_edit", "Gelir / gider kaydı düzenleme"],
  ["transactions_delete", "Gelir / gider kaydı silme"],
  ["customers_view", "Cari hesapları görüntüleme"],
  ["customers_add", "Cari hesap ekleme"],
  ["customers_edit", "Cari hesap düzenleme"],
  ["customers_delete", "Cari hesap silme"],
  ["reports_monthly_view", "Aylık raporları görüntüleme"],
  ["reports_annual_view", "Yıllık raporları görüntüleme"],
  ["reports_export", "Raporları dışa aktarma"],
  ["year_settings_edit", "Yıl ve bilanço ayarlarını düzenleme"],
  ["users_view", "Kullanıcıları görüntüleme"],
  ["users_create", "Kullanıcı oluşturma yetkisi"],
  ["users_permissions_edit", "Kullanıcı izinlerini düzenleme"],
  ["expense_categories_add", "Gider kategorisi oluşturma"],
];

let yenrowsIsOwner = false;
let adminUsers = [];
let selectedAdminUser = null;
let categoryType = "income";

function adminDialog(id, title, content) {
  let dialog = $(id);

  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = id;
    dialog.className = "app-dialog";
    document.body.appendChild(dialog);
  }

  dialog.innerHTML = `
    <div class="dialog-head">
      <h2>${title}</h2>
      <button type="button" class="mini-btn" data-close="${id}">Kapat</button>
    </div>
    <div class="admin-dialog-content">${content}</div>
  `;

  dialog.querySelector("[data-close]").onclick = () => dialog.close();

  return dialog;
}

async function checkOwner() {
  const { data, error } = await supabase.rpc("is_owner");

  if (error) {
    yenrowsIsOwner = false;
    throw error;
  }

  yenrowsIsOwner = data === true;
  return yenrowsIsOwner;
}

/* KATEGORİ YÖNETİMİ */

window.openCategoryManager = async function(type) {
  if (
    !yenrowsIsOwner &&
    (type !== "expense" || !allowed("expense_categories_add"))
  ) {
    toast("Bu kategori işlemi için yetkiniz bulunmuyor.");
    return;
  }
  categoryType = type;

  const title = type === "income"
    ? "Gelir Kategorileri"
    : "Gider Kategorileri";

  const dialog = adminDialog(
    "categoryManagerDialog",
    title,
    `
      <form id="adminCategoryForm">
        <label>Yeni kategori adı</label>
        <div class="row">
          <input id="adminCategoryName" required maxlength="80"
            placeholder="Kategori adı">
          <button class="primary" type="submit">Ekle</button>
        </div>
      </form>
      <div id="adminCategoryList" style="margin-top:18px">
        Yükleniyor...
      </div>
      <p id="adminCategoryMessage" class="message"></p>
    `
  );

  dialog.showModal();

  $("adminCategoryForm").onsubmit = saveAdminCategory;

  await renderAdminCategories();
}

async function renderAdminCategories() {
  const list = $("adminCategoryList");

  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .eq("type", categoryType)
    .order("name");

  if (error) {
    list.textContent = "Kategoriler yüklenemedi: " + error.message;
    return;
  }

  list.innerHTML = data.map(item => `
    <div class="row" style="justify-content:space-between;margin:8px 0;padding:8px;border-bottom:1px solid #ddd">
      <span>${esc(item.name)}</span>
     ${yenrowsIsOwner ? `
  <button type="button" class="mini-btn"
    data-category-delete="${esc(item.id)}">Sil</button>
` : ""}
    </div>
  `).join("") || '<p class="muted">Henüz kategori yok.</p>';

  list.querySelectorAll("[data-category-delete]").forEach(button => {
    button.onclick = () => deleteAdminCategory(button.dataset.categoryDelete);
  });
}

async function saveAdminCategory(e) {
    e.preventDefault();

  if (
    categoryType === "expense" &&
    !allowed("expense_categories_add")
  ) {
    toast("Gider kategorisi ekleme yetkiniz bulunmuyor.");
    return;
  }

  const name = $("adminCategoryName").value.trim();

  if (!name) return;

  const { error } = await supabase
    .from("categories")
    .insert({
      type: categoryType,
      name
    });

  if (error) {
    $("adminCategoryMessage").textContent = "Hata: " + error.message;
    return;
  }

  $("adminCategoryName").value = "";

  await loadCategories();
  fillCategories($("txType").value);

  await renderAdminCategories();

  toast("Kategori eklendi.");
}

async function deleteAdminCategory(id) {
  if (!confirm("Bu kategori silinsin mi?")) return;

  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", id);

  if (error) {
    toast("Kategori silinemedi: " + error.message);
    return;
  }

  await loadCategories();
  fillCategories($("txType").value);
  await renderAdminCategories();

  toast("Kategori silindi.");
}

/* KULLANICI YÖNETİMİ */


async function openUserManager() {
  if (!yenrowsIsOwner) {
    toast("Bu bölüm yalnızca ana yöneticiye açıktır.");
    return;
  }

  const dialog = adminDialog(
    "userManagerDialog",
    "Kullanıcı Yönetimi",
    `
      <h3>Yeni Çalışan Oluştur</h3>

      <form id="createEmployeeForm" style="margin-bottom:20px;">
        <label>
          E-posta adresi
          <input id="newEmployeeEmail" type="email"
            required placeholder="calisan@firma.com">
        </label>

        <label>
          Geçici şifre
          <input id="newEmployeePassword" type="password"
            minlength="8" required placeholder="En az 8 karakter">
        </label>

        <button type="submit" class="primary">
          Çalışan Hesabı Oluştur
        </button>
      </form>

      <hr style="margin:18px 0">

      <h3>Mevcut Kullanıcılar</h3>

      <div style="margin:12px 0">
        <button type="button" class="primary" id="reloadAdminUsers">
          Kullanıcıları Yenile
        </button>
      </div>

      <div id="adminUserList">Yükleniyor...</div>

      <hr style="margin:18px 0">

      <div id="adminPermissionEditor">
        <p class="muted">İzinlerini düzenlemek için bir kullanıcı seçin.</p>
      </div>
    `
  );

  dialog.showModal();

  $("reloadAdminUsers").onclick = loadAdminUsers;

  $("createEmployeeForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = $("newEmployeeEmail").value.trim();
    const password = $("newEmployeePassword").value;
    const button = event.currentTarget.querySelector("button");

    button.disabled = true;
    button.textContent = "Oluşturuluyor...";

    try {
      const { data, error } = await supabase.functions.invoke("smart-service",
        { body: { email, password } }
      );

      if (error) throw error;
      if (!data?.success) {
        throw new Error(data?.error || "Kullanıcı oluşturulamadı.");
      }

      toast("Çalışan hesabı oluşturuldu.");
      $("createEmployeeForm").reset();

      await loadAdminUsers();

    } catch (error) {
      console.error("Çalışan oluşturma hatası:", error);
      toast("Hata: " + error.message);
    } finally {
      button.disabled = false;
      button.textContent = "Çalışan Hesabı Oluştur";
    }
  });

  await loadAdminUsers();
}


async function loadAdminUsers() {
  const list = $("adminUserList");

  list.textContent = "Kullanıcılar yükleniyor...";

  const { data, error } = await supabase
    .from("profiles")
    .select("id,email,is_active,permissions")
    .order("email");

  if (error) {
    list.textContent = "Kullanıcılar yüklenemedi: " + error.message;
    return;
  }

  adminUsers = data || [];

  list.innerHTML = adminUsers.map(user => `
    <div style="padding:10px;border-bottom:1px solid #ddd">
      <div class="row" style="justify-content:space-between;align-items:center">
        <div>
          <strong>${esc(user.email)}</strong>
          <div class="muted">
            ${user.is_active ? "Aktif" : "Pasif"}
            ${user.id === currentUser.id ? " · Ana yönetici hesabı" : ""}
          </div>
        </div>
        <button type="button" class="mini-btn"
          data-user-edit="${esc(user.id)}">
          İzinleri Yönet
        </button>
      </div>
    </div>
  `).join("") || "<p>Kullanıcı bulunamadı.</p>";

  list.querySelectorAll("[data-user-edit]").forEach(button => {
    button.onclick = () => {
      const user = adminUsers.find(x => x.id === button.dataset.userEdit);
      if (user) renderPermissionEditor(user);
    };
  });
}


function renderPermissionEditor(user) {
  selectedAdminUser = user;

  const isSelf = user.id === currentUser.id;
  const permissions = user.permissions || {};
  const editor = $("adminPermissionEditor");

  if (isSelf) {
    editor.innerHTML = `
      <h3>${esc(user.email)}</h3>
      <p class="yp-admin-note">
        Ana yönetici hesabının izinleri bu ekrandan değiştirilemez.
      </p>
    `;
    return;
  }

  const groups = [
    {
      title: "Gelir / Gider Yönetimi",
      subtitle: "Finansal işlem kayıtları",
      keys: [
        "transactions_view",
        "transactions_add",
        "transactions_edit",
        "transactions_delete"
      ]
    },
    {
      title: "Cari Hesap Yönetimi",
      subtitle: "Müşteri ve cari hesap işlemleri",
      keys: [
        "customers_view",
        "customers_add",
        "customers_edit",
        "customers_delete"
      ]
    },
    {
      title: "Raporlama ve Excel",
      subtitle: "Raporlar ve dışa aktarma",
      keys: [
        "reports_monthly_view",
        "reports_annual_view",
        "reports_export"
      ]
    },
    {
      title: "Sistem ve Kullanıcı Yönetimi",
      subtitle: "Ayarlar ve çalışan yönetimi",
      keys: [
        "year_settings_edit",
        "users_view",
        "users_create",
        "users_permissions_edit",
        "expense_categories_add"
      ]
    }
  ];

  editor.innerHTML = `
    <div class="yp-admin-editor-head">
      <div>
        <span class="yp-admin-eyebrow">ÇALIŞAN YETKİLERİ</span>
        <h3>${esc(user.email)}</h3>
      </div>
      <span class="yp-admin-count" id="ypPermissionCount">0 / 16 yetki</span>
    </div>

    <label class="yp-admin-active">
      <input type="checkbox" id="adminUserActive"
        ${user.is_active ? "checked" : ""}>
      <span>
        <strong>Kullanıcı hesabı aktif</strong>
        <small>Pasif hesap uygulamaya giriş yapamaz.</small>
      </span>
    </label>

    <div class="yp-admin-tools">
      <input
        type="search"
        id="ypPermissionSearch"
        placeholder="Yetki ara..."
      >
      <button type="button" id="ypPermissionSelectAll">
        Tümünü Seç
      </button>
    </div>

    <div class="yp-admin-groups">
      ${groups.map((group, index) => `
        <section class="yp-admin-group" data-group="${index}">
          <div class="yp-admin-group-head">
            <div>
              <strong>${group.title}</strong>
              <small>${group.subtitle}</small>
            </div>
            <button type="button" data-group-toggle="${index}">
              Tümünü Seç
            </button>
          </div>

          <div class="yp-admin-group-body">
            ${group.keys.map(key => {
              const item = ADMIN_PERMISSIONS.find(p => p[0] === key);
              if (!item) return "";

              return `
                <label class="yp-admin-permission">
                  <input
                    type="checkbox"
                    class="admin-permission"
                    data-permission="${key}"
                    ${permissions[key] === true ? "checked" : ""}
                  >
                  <span>${item[1]}</span>
                </label>
              `;
            }).join("")}
          </div>
        </section>
      `).join("")}
    </div>

    <div class="yp-admin-save-area">
      <span id="adminPermissionMessage" class="message"></span>
      <button type="button" class="primary" id="saveAdminPermissions">
        İzinleri Kaydet
      </button>
    </div>
  `;

  const inputs = [...editor.querySelectorAll(".admin-permission")];
  const count = $("ypPermissionCount");
  const selectAll = $("ypPermissionSelectAll");

  function updatePermissionCount() {
    const selected = inputs.filter(input => input.checked).length;
    count.textContent = `${selected} / ${inputs.length} yetki`;

    selectAll.textContent =
      selected === inputs.length ? "Tümünü Kaldır" : "Tümünü Seç";

    groups.forEach((group, index) => {
      const groupInputs = inputs.filter(input =>
        group.keys.includes(input.dataset.permission)
      );

      const button = editor.querySelector(
        `[data-group-toggle="${index}"]`
      );

      if (button) {
        button.textContent =
          groupInputs.length &&
          groupInputs.every(input => input.checked)
            ? "Tümünü Kaldır"
            : "Tümünü Seç";
      }
    });
  }

  inputs.forEach(input => {
    input.addEventListener("change", updatePermissionCount);
  });

  selectAll.addEventListener("click", () => {
    const shouldCheck = inputs.some(input => !input.checked);
    inputs.forEach(input => input.checked = shouldCheck);
    updatePermissionCount();
  });

  groups.forEach((group, index) => {
    const button = editor.querySelector(
      `[data-group-toggle="${index}"]`
    );

    button.addEventListener("click", () => {
      const groupInputs = inputs.filter(input =>
        group.keys.includes(input.dataset.permission)
      );

      const shouldCheck = groupInputs.some(input => !input.checked);
      groupInputs.forEach(input => input.checked = shouldCheck);

      updatePermissionCount();
    });
  });

  $("ypPermissionSearch").addEventListener("input", event => {
    const term = event.target.value.toLocaleLowerCase("tr");

    editor.querySelectorAll(".yp-admin-group").forEach(group => {
      let visible = 0;

      group.querySelectorAll(".yp-admin-permission").forEach(label => {
        const match = label.textContent
          .toLocaleLowerCase("tr")
          .includes(term);

        label.style.display = match ? "flex" : "none";
        if (match) visible++;
      });

      group.style.display = visible ? "" : "none";
    });
  });

  updatePermissionCount();

  $("saveAdminPermissions").onclick = saveAdminPermissions;
}


async function saveAdminPermissions() {
  if (!selectedAdminUser) return;

  const permissions = {};

  document.querySelectorAll(".admin-permission").forEach(input => {
    permissions[input.dataset.permission] = input.checked;
  });

  const isActive = $("adminUserActive").checked;

  const { error } = await supabase.rpc("owner_set_user_access", {
    target_user_id: selectedAdminUser.id,
    new_permissions: permissions,
    new_is_active: isActive
  });

  if (error) {
    $("adminPermissionMessage").textContent =
      "Kaydedilemedi: " + error.message;
    return;
  }

  $("adminPermissionMessage").textContent =
    "Kullanıcı izinleri başarıyla kaydedildi.";

  await loadAdminUsers();

  toast("Kullanıcı izinleri güncellendi.");
}

/* YÖNETİM BUTONLARINI BAĞLA */


async function initYenrowsAdmin() {
  try {
    await checkOwner();
  } catch (error) {
    console.error("Yönetici kontrolü:", error.message);
    yenrowsIsOwner = false;
  }

  const incomeButton = $("incomeCategoriesBtn");
  const expenseButton = $("expenseCategoriesBtn");
  const userButton = $("userManagementBtn");

  if (incomeButton) {
    incomeButton.onclick = () => openCategoryManager("income");
  }

  if (expenseButton) {
    expenseButton.onclick = () => openCategoryManager("expense");
  }

  if (userButton) {
    userButton.onclick = openUserManager;
  }

  if (!yenrowsIsOwner) {
    if (incomeButton) {
      incomeButton.style.display = "none";
    }

    if (expenseButton) {
      expenseButton.style.display =
        allowed("expense_categories_add") ? "" : "none";
    }

    if (userButton) {
      userButton.style.display = "none";
    }
  }
}

/* GİRİŞ SONRASI YÖNETİM KONTROLÜ */

const originalShowApp = showApp;

showApp = function() {
  originalShowApp();
  initYenrowsAdmin();
};


/* =====================================================
   YENROWS - KULLANICI İZİNLERİ VE EKRAN KONTROLÜ
===================================================== */

let MY_PERMISSIONS = {};

async function loadMyPermissions() {
  MY_PERMISSIONS = {};

  const owner = await checkOwner();

  if (owner) return;

  const { data, error } = await supabase
    .from("profiles")
    .select("permissions,is_active")
    .eq("id", currentUser.id)
    .single();

  if (error) throw error;

  if (!data.is_active) {
    await supabase.auth.signOut();
    currentUser = null;
    showLogin("Hesabınız pasif durumda. Ana yöneticiyle görüşün.");
    throw new Error("Hesap pasif.");
  }

  MY_PERMISSIONS = data.permissions || {};
}

function allowed(key) {
  return yenrowsIsOwner || MY_PERMISSIONS[key] === true;
}

/* Kullanıcının erişebileceği verileri yükle */
loadAll = async function() {
  await loadMyPermissions();

  transactions = [];
  customers = [];

  settings = {
    year: activeYear(),
    opening_balance: 0,
    assets: 0,
    liabilities: 0
  };

  const tasks = [];
  const keys = [];

  if (allowed("transactions_view")) {
    keys.push("transactions");
    tasks.push(
      supabase
        .from("transactions")
        .select("*")
        .order("date", { ascending: false })
    );
  }

  if (allowed("customers_view")) {
    keys.push("customers");
    tasks.push(
      supabase
        .from("customers")
        .select("*")
        .order("name")
    );
  }

  if (allowed("reports_annual_view") || allowed("year_settings_edit")) {
    keys.push("settings");
    tasks.push(
      supabase
        .from("year_settings")
        .select("*")
        .eq("year", activeYear())
        .maybeSingle()
    );
  }

  const results = await Promise.all(tasks);

  results.forEach((result, index) => {
    if (result.error) throw result.error;

    if (keys[index] === "transactions") {
      transactions = result.data || [];
    }

    if (keys[index] === "customers") {
      customers = result.data || [];
    }

    if (keys[index] === "settings" && result.data) {
      settings = result.data;
    }
  });

  renderDashboard();
  renderTransactions();
  renderCustomers();
  renderReports();
  fillCustomerOptions();
  applyPermissionVisibility();
};
 
/* Ekran ve buton yetkileri */
function applyPermissionVisibility() {
  const rules = [
    ["transactionsPage", "transactions_view"],
    ["customersPage", "customers_view"],
    ["reportsPage", "reports_annual_view"]
  ];

  rules.forEach(([pageId, permission]) => {
    const page = $(pageId);
    if (page) {
      page.dataset.denied = allowed(permission) ? "false" : "true";
    }
  });

  document.querySelectorAll(".nav-item").forEach(button => {
    const page = button.dataset.page;

    const permission = {
      transactions: "transactions_view",
      customers: "customers_view",
      reports: "reports_annual_view"
    }[page];

    if (permission) {
      button.style.display = allowed(permission) ? "" : "none";
    }
  });

  const buttonRules = [
    ["addTransactionBtn", "transactions_add"],
    ["quickAddBtn", "transactions_add"],
    ["addCustomerBtn", "customers_add"],
    ["csvBtn", "reports_export"],
    ["exportJsonBtn", "reports_export"],
    ["settingsForm", "year_settings_edit"]
  ];

  buttonRules.forEach(([id, permission]) => {
    const element = $(id);
    if (element) {
      element.style.display = allowed(permission) ? "" : "none";
    }
  });

  if (!allowed("users_view")) {
    ["userManagementBtn", "permissionsBtn"].forEach(id => {
      if ($(id)) $(id).style.display = "none";
    });
  }

  if (!allowed("transactions_view") &&
      $("dashboardPage")) {
    $("dashboardPage").dataset.denied = "false";
  }
}

/* Yetkisi olmayan sayfaya geçişi engelle */
const originalGo = go;

go = function(page) {
  const permission = {
    transactions: "transactions_view",
    customers: "customers_view",
    reports: "reports_annual_view"
  }[page];

  if (permission && !allowed(permission)) {
    toast("Bu ekran için yetkiniz bulunmuyor.");
    return;
  }

  originalGo(page);
};

/* Finans tablosunda düzenle ve sil butonları */
const originalRenderTransactions = renderTransactions;

renderTransactions = function() {
  originalRenderTransactions();

  document.querySelectorAll("[data-edit]").forEach(button => {
    if (!allowed("transactions_edit")) {
      button.style.display = "none";
    }
  });

  document.querySelectorAll("[data-delete]").forEach(button => {
    if (!allowed("transactions_delete")) {
      button.style.display = "none";
    }
  });
};

/* Cari tablosunda sil butonu */
const originalRenderCustomers = renderCustomers;

renderCustomers = function() {
  originalRenderCustomers();

  document.querySelectorAll("[data-customer-delete]").forEach(button => {
    if (!allowed("customers_delete")) {
      button.style.display = "none";
    }
  });
};

/* Yeni kayıt ve silme işlemlerinde ek kontrol */
const originalOpenNewTransaction = openNewTransaction;

openNewTransaction = function() {
  if (!allowed("transactions_add")) {
    toast("Kayıt ekleme yetkiniz yok.");
    return;
  }

  originalOpenNewTransaction();
};

const originalEditTransaction = editTransaction;

editTransaction = function(id) {
  if (!allowed("transactions_edit")) {
    toast("Düzenleme yetkiniz yok.");
    return;
  }

  originalEditTransaction(id);
};

const originalDeleteTransaction = deleteTransaction;

deleteTransaction = function(id) {
  if (!allowed("transactions_delete")) {
    toast("Silme yetkiniz yok.");
    return;
  }

  originalDeleteTransaction(id);
};

const originalAddCustomer = addCustomer;

addCustomer = async function(e) {
  if (!allowed("customers_add")) {
    e.preventDefault();
    toast("Cari ekleme yetkiniz yok.");
    return;
  }

  return originalAddCustomer(e);
};

/* Ana yönetici ve çalışan için açılış */
const previousShowApp = showApp;

showApp = function() {
  previousShowApp();
  applyPermissionVisibility();
};

/* YENROWS - KULLANICI YÖNETİMİ TASARIM DÜZELTMESİ */

const adminStyle = document.createElement("style");

adminStyle.textContent = `
#userManagerDialog,
#categoryManagerDialog {
  width: min(760px, 94vw);
  max-width: 94vw;
  max-height: 88vh;
  padding: 22px;
  border: 0;
  border-radius: 16px;
  box-sizing: border-box;
  overflow: hidden;
  background: var(--card, #fff);
  color: var(--text, #17283b);
  box-shadow: 0 20px 70px rgba(0,0,0,.25);
}

#userManagerDialog::backdrop,
#categoryManagerDialog::backdrop {
  background: rgba(10,20,35,.65);
  backdrop-filter: blur(3px);
}

#userManagerDialog .dialog-head,
#categoryManagerDialog .dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 15px;
  margin-bottom: 15px;
  border-bottom: 1px solid #e5eaf0;
}

#userManagerDialog .dialog-head h2,
#categoryManagerDialog .dialog-head h2 {
  font-size: 20px;
  margin: 0;
}

#userManagerDialog .admin-dialog-content,
#categoryManagerDialog .admin-dialog-content {
  max-height: calc(88vh - 100px);
  overflow-y: auto;
  padding: 2px 5px 12px 2px;
}

#adminUserList > div {
  background: #f6f8fb;
  border: 1px solid #e7ebf0;
  border-radius: 10px;
  margin-bottom: 9px;
  padding: 13px !important;
}

#adminUserList strong {
  font-size: 14px;
  overflow-wrap: anywhere;
}

#adminPermissionEditor {
  background: #f7f9fc;
  border: 1px solid #e5eaf0;
  border-radius: 12px;
  padding: 16px;
  margin-top: 16px;
}

#adminPermissionEditor h3 {
  font-size: 16px;
  margin: 0 0 12px;
  overflow-wrap: anywhere;
}

#adminPermissionEditor h4 {
  margin: 15px 0;
}

#adminPermissionEditor > div {
  display: grid !important;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px !important;
}

#adminPermissionEditor label {
  background: white;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 10px;
  font-size: 13px;
  line-height: 1.4;
  min-width: 0;
  overflow-wrap: anywhere;
}

#adminPermissionEditor input {
  flex-shrink: 0;
  accent-color: #2563eb;
}

#adminPermissionEditor button,
#adminUserList button {
  cursor: pointer;
}

#adminPermissionEditor #saveAdminPermissions {
  width: 100%;
  min-height: 44px;
  border-radius: 9px;
}

#adminCategoryForm .row {
  display: flex;
  gap: 8px;
}

#adminCategoryName {
  min-width: 0;
  flex: 1;
}

@media(max-width:600px) {
  #userManagerDialog,
  #categoryManagerDialog {
    width: 96vw;
    max-width: 96vw;
    max-height: 92vh;
    padding: 15px;
  }

  #userManagerDialog .admin-dialog-content,
  #categoryManagerDialog .admin-dialog-content {
    max-height: calc(92vh - 85px);
  }

  #adminPermissionEditor > div {
    grid-template-columns: 1fr !important;
  }

  #adminUserList .row {
    align-items: flex-start !important;
    flex-wrap: wrap;
  }

  #adminUserList button {
    width: 100%;
  }

  #adminCategoryForm .row {
    flex-wrap: wrap;
  }
}
`;

document.head.appendChild(adminStyle);

/* YENROWS - KATEGORİ PENCERESİ GÖRÜNÜM DÜZELTMESİ */

const categoryFixStyle = document.createElement("style");

categoryFixStyle.textContent = `
#categoryManagerDialog {
  width: min(480px, 92vw);
  max-width: 92vw;
  max-height: 85vh;
  padding: 22px;
  box-sizing: border-box;
  overflow: hidden;
  border: none;
  border-radius: 16px;
}

#categoryManagerDialog .dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 16px;
}

#categoryManagerDialog .dialog-head h2 {
  font-size: 19px !important;
  line-height: 1.3;
  margin: 0;
}

#categoryManagerDialog .admin-dialog-content {
  max-height: calc(85vh - 90px);
  overflow-y: auto;
  width: 100%;
  box-sizing: border-box;
}

#categoryManagerDialog #adminCategoryForm {
  width: 100%;
  box-sizing: border-box;
}

#categoryManagerDialog #adminCategoryForm label {
  display: block;
  font-size: 13px !important;
  margin-bottom: 7px;
}

#categoryManagerDialog #adminCategoryForm .row {
  display: grid !important;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  width: 100%;
}

#categoryManagerDialog #adminCategoryName {
  width: 100%;
  min-width: 0;
  height: 42px;
  box-sizing: border-box;
  font-size: 14px !important;
}

#categoryManagerDialog #adminCategoryForm button {
  height: 42px;
  padding: 0 17px;
  font-size: 13px !important;
  white-space: nowrap;
}

#categoryManagerDialog #adminCategoryList {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  box-sizing: border-box;
}

#categoryManagerDialog #adminCategoryList > div {
  display: flex !important;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  min-width: 0;
  margin: 0 !important;
  padding: 10px 12px !important;
  box-sizing: border-box;
  background: #f5f7fa;
  border: 1px solid #e5eaf0 !important;
  border-radius: 9px;
}

#categoryManagerDialog #adminCategoryList span {
  flex: 1;
  min-width: 0;
  font-size: 13px !important;
  line-height: 1.4;
  font-weight: 500;
  overflow-wrap: anywhere;
}

#categoryManagerDialog #adminCategoryList button {
  flex-shrink: 0;
  padding: 7px 12px;
  font-size: 12px !important;
  border-radius: 7px;
}

#categoryManagerDialog .message {
  font-size: 12px;
}

@media(max-width:480px) {
  #categoryManagerDialog {
    width: 94vw;
    padding: 15px;
  }

  #categoryManagerDialog #adminCategoryForm .row {
    grid-template-columns: 1fr;
  }

  #categoryManagerDialog #adminCategoryForm button {
    width: 100%;
  }
}
`;

document.head.appendChild(categoryFixStyle);

/* =====================================================
   YENROWS - RAPOR, YEDEKLEME VE BİLANÇO İZİNLERİ
===================================================== */

// Yetkisiz kullanıcıların ilgili butonlarını gizle
const yenrowsOldApplyVisibility = applyPermissionVisibility;

applyPermissionVisibility = function() {
  yenrowsOldApplyVisibility();

  const exportAllowed = allowed("reports_export");
  const settingsAllowed = allowed("year_settings_edit");

  ["csvBtn", "printBtn", "exportJsonBtn"].forEach(id => {
    const element = $(id);
    if (element) {
      element.style.display = exportAllowed ? "" : "none";
    }
  });

  const importInput = $("importJson");
  if (importInput) {
    importInput.style.display = yenrowsIsOwner ? "" : "none";
  }

  const settingsForm = $("settingsForm");
  if (settingsForm) {
    settingsForm.style.display = settingsAllowed ? "" : "none";
  }
};

// CSV dışa aktarma
if ($("csvBtn")) {
  $("csvBtn").onclick = () => {
    if (!allowed("reports_export")) {
      toast("Rapor dışa aktarma yetkiniz yok.");
      return;
    }

    exportCSV();
  };
}

// Yazdırma ve PDF
if ($("printBtn")) {
  $("printBtn").onclick = () => {
    if (!allowed("reports_export")) {
      toast("Rapor yazdırma yetkiniz yok.");
      return;
    }

    window.print();
  };
}

// JSON yedekleme
if ($("exportJsonBtn")) {
  $("exportJsonBtn").onclick = () => {
    if (!allowed("reports_export")) {
      toast("Yedek alma yetkiniz yok.");
      return;
    }

    exportBackup();
  };
}

// JSON yedeğini içe aktarma yalnızca ana yöneticiye açık
if ($("importJson")) {
  $("importJson").onchange = e => {
    const file = e.target.files[0];

    if (!file) return;

    if (!yenrowsIsOwner) {
      toast("Yedek yükleme yalnızca ana yöneticiye açıktır.");
      e.target.value = "";
      return;
    }

    importBackup(file);
  };
}

// Yıllık bilanço ayarlarını kaydetme
if ($("settingsForm")) {
  $("settingsForm").onsubmit = e => {
    e.preventDefault();

    if (!allowed("year_settings_edit")) {
      toast("Bilanço ayarlarını değiştirme yetkiniz yok.");
      return;
    }

    saveSettings(e);
  };
}
document.addEventListener("click", function(event) {
  const button = event.target.closest("[data-delete-customer]");

  if (!button) return;

  const customerId = button.dataset.deleteCustomer;

  deletePassiveCustomer(customerId);
});

window.toggleCustomerMovements = function () {
  customerMovementsExpanded = !customerMovementsExpanded;
  renderCustomerMovements();
};
/* YENROWS - GELİR/GİDERDEN KATEGORİ YÖNETİMİNE GEÇİŞ */

function setupQuickCategoryButton() {
  const search = $("txCategorySearch");
  if (!search) return;

  const heading = search.closest(".tx-field-section")
    ?.querySelector(".tx-section-heading");

  if (!heading || document.getElementById("yenrowsQuickAddCategory")) return;

  const button = document.createElement("button");
  button.id = "yenrowsQuickAddCategory";
  button.type = "button";
  button.textContent = "+ Kategori Ekle";

  button.style.cssText = `
    border:0;
    border-radius:9px;
    padding:9px 13px;
    background:linear-gradient(135deg,#f58a36,#df5c12);
    color:white;
    font-size:12px;
    font-weight:700;
    cursor:pointer;
    white-space:nowrap;
  `;

  button.onclick = () => {
    openCategoryManager($("txType").value);
  };

  heading.appendChild(button);
}
/* YENROWS - SABİT FİNANSAL HAREKETLER */
(() => {
  const styleId = "yenrows-fixed-movements";

  function applyFixedMovements() {
    if (document.getElementById(styleId)) return;

    const style = document.createElement("style");
    style.id = styleId;

    style.textContent = `
      #transactionsPage .yp-movements-panel {
        height: 850px !important;
        max-height: 850px !important;
        display: flex !important;
        flex-direction: column !important;
        overflow: hidden !important;
        box-sizing: border-box !important;
      }

      #transactionsPage .yp-movements-panel .yp-table-wrap {
        flex: 1 1 auto !important;
        min-height: 0 !important;
        max-height: none !important;
        height: auto !important;
        overflow-y: auto !important;
        overflow-x: auto !important;
        box-sizing: border-box !important;
      }
    `;

    document.head.appendChild(style);
  }

  applyFixedMovements();
  document.addEventListener("DOMContentLoaded", applyFixedMovements);
})();
/* ==========================================
   YENROWS - YILLIK RAPOR PREMIUM TASARIM
   KALICI SÜRÜM
========================================== */

(() => {
  const styleId = "yenrows-annual-report-permanent";

  function applyAnnualReportDesign() {
    if (!document.getElementById("reportsPage")) return;

    if (!document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;

      style.textContent = `

      /* ANA EKRAN */
      #reportsPage {
        background: #fff8f1 !important;
        padding: 24px !important;
        border-radius: 22px !important;
        color: #000 !important;
        min-height: 100% !important;
      }

      #reportsPage,
      #reportsPage * {
        box-sizing: border-box !important;
        color: #000 !important;
        -webkit-text-fill-color: #000 !important;
      }

      /* ÜST BAŞLIK */
      #reportsPage .toolbar {
        background: linear-gradient(115deg,#f6b477,#f9c99e,#fbe0c5) !important;
        border: 1px solid #f2c49c !important;
        border-radius: 20px !important;
        padding: 30px 32px !important;
        min-height: 125px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: 22px !important;
        margin-bottom: 23px !important;
        box-shadow: 0 8px 24px rgba(183,105,42,.10) !important;
      }

      #reportsPage .toolbar h3 {
        font-size: 27px !important;
        font-weight: 900 !important;
        letter-spacing: -.7px !important;
        margin: 0 0 9px !important;
      }

      #reportsPage .toolbar p {
        display: none !important;
      }

      #reportsPage .year-picker {
        font-size: 13px !important;
        font-weight: 850 !important;
        display: flex !important;
        flex-direction: column !important;
        gap: 8px !important;
      }

      #reportsPage #reportYear {
        min-width: 145px !important;
        height: 47px !important;
        padding: 0 15px !important;
        border: 1px solid #e9b27f !important;
        border-radius: 11px !important;
        background: #fff !important;
        font-size: 16px !important;
        font-weight: 850 !important;
      }

      /* FİLTRELER */
      #reportsPage #reportFilters {
        background: #fff !important;
        border: 1px solid #f0dfce !important;
        border-radius: 17px !important;
        padding: 20px 22px !important;
        margin-bottom: 23px !important;
        display: flex !important;
        flex-wrap: wrap !important;
        align-items: center !important;
        gap: 14px !important;
        box-shadow: 0 5px 18px rgba(91,59,32,.045) !important;
      }

      #reportsPage #reportFilters::before {
        content: "RAPOR FİLTRELERİ";
        display: block;
        width: 100%;
        font-size: 11px;
        font-weight: 900;
        letter-spacing: 1.2px;
        margin-bottom: 3px;
      }

      #reportsPage #reportFilters select {
        flex: 1 1 190px !important;
        min-width: 150px !important;
        height: 48px !important;
        padding: 0 15px !important;
        border: 1px solid #ead8c7 !important;
        border-radius: 10px !important;
        background: #fffaf5 !important;
        font-size: 14px !important;
        font-weight: 750 !important;
      }

      /* VARLIK - BORÇ - ÖZKAYNAK KARTLARINI KALDIR */
      #reportsPage .stats-grid.compact {
        display: none !important;
      }

      /* AYLIK ÖZET PANELİ */
      #reportsPage .panel {
        background: #fff !important;
        border: 1px solid #efdfcf !important;
        border-radius: 19px !important;
        padding: 25px !important;
        margin-top: 0 !important;
        box-shadow: 0 7px 24px rgba(91,59,32,.055) !important;
      }

      #reportsPage .panel-head {
        background: #fff1e4 !important;
        border: 1px solid #f4dfca !important;
        border-radius: 13px !important;
        padding: 19px 22px !important;
        margin-bottom: 22px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: 16px !important;
        flex-wrap: wrap !important;
      }

      #reportsPage .panel-head h3 {
        font-size: 20px !important;
        font-weight: 900 !important;
        margin: 0 !important;
      }

      /* DIŞA AKTARMA BUTONLARI */
      #reportsPage .export-actions {
        display: flex !important;
        flex-wrap: wrap !important;
        gap: 10px !important;
      }

      #reportsPage .export-actions button {
        min-height: 43px !important;
        padding: 0 18px !important;
        border-radius: 10px !important;
        font-size: 13px !important;
        font-weight: 850 !important;
        background: #e9823e !important;
        border: 1px solid #e9823e !important;
        cursor: pointer !important;
        transition: .2s ease !important;
      }

      #reportsPage #csvBtn,
      #reportsPage #printBtn {
        background: #e9823e !important;
        background-color: #e9823e !important;
        color: #000 !important;
        -webkit-text-fill-color: #000 !important;
        border-color: #e9823e !important;
      }

      #reportsPage .export-actions button:hover {
        background: #df7632 !important;
        transform: translateY(-2px) !important;
      }

      /* AYLIK ÖZET TABLOSU */
      #reportsPage .table-wrap {
        width: 100% !important;
        overflow-x: auto !important;
        border: 1px solid #f0e3d7 !important;
        border-radius: 13px !important;
      }

      #reportsPage table {
        width: 100% !important;
        min-width: 620px !important;
        border-collapse: separate !important;
        border-spacing: 0 !important;
      }

      #reportsPage table thead th {
        background: #f8e5d2 !important;
        padding: 18px 20px !important;
        font-size: 12px !important;
        font-weight: 900 !important;
        border-bottom: 2px solid #edc8a5 !important;
        white-space: nowrap !important;
      }

      #reportsPage table tbody td {
        padding: 19px 20px !important;
        font-size: 14px !important;
        border-bottom: 1px solid #f1e9e1 !important;
        font-weight: 650 !important;
        background: #fff !important;
      }

      #reportsPage table tbody tr:nth-child(even) td {
        background: #fffbf7 !important;
      }

      #reportsPage table tbody tr:hover td {
        background: #fff0e2 !important;
      }

      #reportsPage table tbody td:first-child {
        font-weight: 850 !important;
        white-space: nowrap !important;
      }

      #reportsPage table tbody td:not(:first-child) {
        text-align: right !important;
        font-variant-numeric: tabular-nums !important;
      }

      #reportsPage #reportFoot th {
        background: #f9e2cc !important;
        padding: 19px 20px !important;
        font-size: 14px !important;
        font-weight: 900 !important;
        border-top: 2px solid #e99a59 !important;
      }

      #reportsPage #reportFoot th:not(:first-child) {
        text-align: right !important;
        font-variant-numeric: tabular-nums !important;
      }

      /* MOBİL UYUMLULUK */
      @media(max-width:850px) {
        #reportsPage {
          padding: 13px !important;
          border-radius: 14px !important;
        }

        #reportsPage .toolbar {
          flex-direction: column !important;
          align-items: flex-start !important;
          padding: 23px !important;
        }

        #reportsPage .panel {
          padding: 15px !important;
        }

        #reportsPage .panel-head {
          flex-direction: column !important;
          align-items: flex-start !important;
        }

        #reportsPage .export-actions {
          width: 100% !important;
        }

        #reportsPage .export-actions button {
          flex: 1 1 130px !important;
        }
      }

      `;

      document.head.appendChild(style);
    }

    /* AÇIKLAMA YAZISINI KALDIR */
    document.querySelectorAll("#reportsPage p").forEach(el => {
      if (
        el.textContent.trim() ===
        "Aylık gelir-gider, varlık, borç ve özkaynak görünümü."
      ) {
        el.style.setProperty("display", "none", "important");
      }
    });
  }

  applyAnnualReportDesign();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyAnnualReportDesign);
  }

  const observer = new MutationObserver(() => {
    applyAnnualReportDesign();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true
  });

  console.log("YENROWS: Yıllık Rapor kalıcı tasarımı yüklendi.");
})();

/* YENROWS - YILLIK RAPOR KALICI SİYAH YAZI VE AÇIKLAMA DÜZELTMESİ */
(() => {
  const pageSelector = "#reportsPage";
  const description =
    "Aylık gelir-gider, varlık, borç ve özkaynak görünümü.";

  function applyAnnualReportTextFix() {
    const page = document.querySelector(pageSelector);
    if (!page) return;

    page.querySelectorAll("*").forEach(el => {
      el.style.setProperty("color", "#000000", "important");
      el.style.setProperty(
        "-webkit-text-fill-color",
        "#000000",
        "important"
      );

      if (el.children.length === 0 &&
          el.textContent.trim() === description) {
        el.style.setProperty("display", "none", "important");
      }
    });
  }

  function startAnnualReportFix() {
    const page = document.querySelector(pageSelector);
    if (!page) return;

    applyAnnualReportTextFix();

    if (page.dataset.annualTextFixStarted === "true") return;
    page.dataset.annualTextFixStarted = "true";

    const observer = new MutationObserver(() => {
      applyAnnualReportTextFix();
    });

    observer.observe(page, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  startAnnualReportFix();
  document.addEventListener("DOMContentLoaded", startAnnualReportFix);
})();

/* YENROWS - KALICI GELİŞMİŞ KULLANICI YÖNETİMİ TASARIMI */
(() => {
  if (document.getElementById("yenrows-admin-premium-style")) return;

  const style = document.createElement("style");
  style.id = "yenrows-admin-premium-style";

  style.textContent = `
    #userManagerDialog {
      width: min(1080px, 96vw) !important;
      max-width: 1080px !important;
      max-height: 92vh !important;
      padding: 0 !important;
      border: 0 !important;
      border-radius: 20px !important;
      background: #f3f6fa !important;
      color: #10243a !important;
      overflow: hidden !important;
      box-shadow: 0 24px 80px #10243a35 !important;
    }

    #userManagerDialog::backdrop {
      background: #10243a99 !important;
      backdrop-filter: blur(4px);
    }

    #userManagerDialog .dialog-head {
      padding: 22px 26px !important;
      background: #10243a !important;
      color: white !important;
      border: 0 !important;
      margin: 0 !important;
    }

    #userManagerDialog .dialog-head h2 {
      color: white !important;
      font-size: 21px !important;
    }

    #userManagerDialog .admin-dialog-content {
      padding: 24px !important;
      max-height: calc(92vh - 75px) !important;
      overflow-y: auto !important;
    }

    #userManagerDialog .admin-dialog-content h3 {
      color: #10243a !important;
    }

    #createEmployeeForm {
      display: grid !important;
      grid-template-columns: 1fr 1fr auto !important;
      align-items: end !important;
      gap: 14px !important;
      padding: 18px !important;
      background: white !important;
      border: 1px solid #e3e9ef !important;
      border-radius: 14px !important;
    }

    #createEmployeeForm label {
      display: grid !important;
      gap: 7px !important;
      color: #263b50 !important;
      font-size: 13px !important;
      font-weight: 600 !important;
    }

    #createEmployeeForm input {
      width: 100% !important;
      min-width: 0 !important;
      padding: 11px !important;
      border: 1px solid #d8e0e8 !important;
      border-radius: 9px !important;
      background: #fbfcfe !important;
      color: #10243a !important;
    }

    #createEmployeeForm button,
    #adminPermissionEditor #saveAdminPermissions {
      background: #e9823e !important;
      color: white !important;
      border: 0 !important;
      border-radius: 9px !important;
      padding: 12px 17px !important;
      font-weight: 700 !important;
    }

    #adminUserList {
      display: grid !important;
      grid-template-columns: repeat(auto-fit,minmax(245px,1fr)) !important;
      gap: 12px !important;
    }

    #adminUserList > div {
      padding: 15px !important;
      background: white !important;
      border: 1px solid #e0e7ef !important;
      border-radius: 12px !important;
      box-shadow: 0 3px 10px #10243a08 !important;
    }

    #adminUserList strong {
      color: #10243a !important;
      overflow-wrap: anywhere !important;
    }

    #adminUserList .muted {
      color: #15966a !important;
      font-size: 12px !important;
    }

    #adminUserList button {
      background: #fff0e4 !important;
      color: #a84d17 !important;
      border: 1px solid #f4d1b5 !important;
      border-radius: 8px !important;
      padding: 8px 11px !important;
    }

    #adminPermissionEditor {
      margin-top: 20px !important;
      padding: 21px !important;
      background: white !important;
      border: 1px solid #e0e7ef !important;
      border-radius: 16px !important;
      color: #10243a !important;
    }

    #adminPermissionEditor .yp-admin-editor-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 18px;
    }

    #adminPermissionEditor .yp-admin-eyebrow {
      display: block;
      color: #bd713b;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1px;
      margin-bottom: 6px;
    }

    #adminPermissionEditor h3 {
      margin: 0 !important;
      font-size: 19px !important;
      overflow-wrap: anywhere;
    }

    #adminPermissionEditor .yp-admin-count {
      padding: 8px 12px;
      background: #fff0e4;
      color: #a84d17;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 800;
    }

    #adminPermissionEditor .yp-admin-active {
      display: flex !important;
      align-items: center !important;
      gap: 12px !important;
      padding: 14px !important;
      margin-bottom: 17px !important;
      background: #edf7f2 !important;
      border: 1px solid #d4eadf !important;
      border-radius: 10px !important;
      color: #183653 !important;
    }

    #adminPermissionEditor .yp-admin-active input {
      width: 18px !important;
      height: 18px !important;
      accent-color: #15966a;
    }

    #adminPermissionEditor .yp-admin-active span {
      display: grid;
      gap: 4px;
    }

    #adminPermissionEditor .yp-admin-active small {
      color: #637b70;
      font-size: 11px;
    }

    #adminPermissionEditor .yp-admin-tools {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }

    #adminPermissionEditor #ypPermissionSearch {
      flex: 1;
      min-width: 190px;
      padding: 11px 13px;
      border: 1px solid #dce3eb;
      border-radius: 9px;
      background: #fbfcfe;
      color: #10243a;
    }

    #adminPermissionEditor #ypPermissionSelectAll {
      border: 1px solid #e6b68f;
      color: #a84d17;
      background: #fff4eb;
      padding: 10px 13px;
      border-radius: 9px;
      font-weight: 700;
      cursor: pointer;
    }

    #adminPermissionEditor .yp-admin-groups {
      display: grid;
      grid-template-columns: repeat(2,minmax(0,1fr));
      gap: 14px;
    }

    #adminPermissionEditor .yp-admin-group {
      border: 1px solid #e2e8ef;
      border-radius: 12px;
      overflow: hidden;
      min-width: 0;
    }

    #adminPermissionEditor .yp-admin-group-head {
      padding: 13px 14px;
      background: #f2f5f9;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }

    #adminPermissionEditor .yp-admin-group-head strong {
      color: #10243a;
      font-size: 13px;
    }

    #adminPermissionEditor .yp-admin-group-head small {
      display: block;
      color: #718096;
      font-size: 11px;
      margin-top: 4px;
    }

    #adminPermissionEditor .yp-admin-group-head button {
      border: 0;
      border-radius: 7px;
      padding: 7px 9px;
      background: white;
      color: #a84d17;
      font-size: 11px;
      cursor: pointer;
      white-space: nowrap;
    }

    #adminPermissionEditor .yp-admin-group-body {
      padding: 8px 13px;
    }

    #adminPermissionEditor .yp-admin-permission {
      display: flex !important;
      align-items: center !important;
      gap: 10px !important;
      padding: 11px 2px !important;
      margin: 0 !important;
      border-bottom: 1px solid #edf0f4;
      color: #263b50 !important;
      font-size: 13px !important;
      cursor: pointer;
    }

    #adminPermissionEditor .yp-admin-permission:last-child {
      border-bottom: 0;
    }

    #adminPermissionEditor .yp-admin-permission input {
      width: 17px !important;
      height: 17px !important;
      accent-color: #e9823e;
      flex-shrink: 0;
    }

    #adminPermissionEditor .yp-admin-save-area {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-top: 18px;
      padding-top: 15px;
      border-top: 1px solid #e7ebf0;
    }

    #adminPermissionEditor #saveAdminPermissions {
      width: auto !important;
      min-width: 180px;
      margin: 0 !important;
    }

    @media(max-width:700px) {
      #createEmployeeForm {
        grid-template-columns: 1fr !important;
      }

      #adminPermissionEditor .yp-admin-groups {
        grid-template-columns: 1fr;
      }

      #userManagerDialog .admin-dialog-content {
        padding: 14px !important;
      }

      #adminPermissionEditor #saveAdminPermissions {
        width: 100% !important;
      }
    }
  `;

  document.head.appendChild(style);
})();
