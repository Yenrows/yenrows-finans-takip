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

function go(page){document.querySelectorAll(".page").forEach(x=>x.classList.add("hidden"));$(page+"Page").classList.remove("hidden");document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===page));$("pageTitle").textContent=({dashboard:"Genel Bakış",transactions:"Gelir / Gider",customers:"Cari Hesaplar",reports:"Yıllık Rapor",settings:"Ayarlar"})[page];if(page==="customers")renderCustomers();if(page==="reports")renderReports();if(page==="transactions")renderTransactions()}
function yearTransactions(y){return transactions.filter(t=>Number(t.date.slice(0,4))===Number(y))}
function sums(y){const list=yearTransactions(y);const income=list.filter(t=>t.type==="income").reduce((a,t)=>a+Number(t.amount),0);const expense=list.filter(t=>t.type==="expense").reduce((a,t)=>a+Number(t.amount),0);return {income,expense,net:income-expense,list}}
async function loadAll(){const [tx,cus,set]=await Promise.all([
  supabase.from("transactions").select("*").order("date",{ascending:false}),
  supabase.from("customers").select("*").order("name"),
  supabase.from("year_settings").select("*").eq("year",activeYear()).maybeSingle()
]);if(tx.error||cus.error)throw tx.error||cus.error;transactions=tx.data||[];customers=cus.data||[];settings=set.data||{year:activeYear(),opening_balance:0,assets:0,liabilities:0};renderDashboard();renderTransactions();renderCustomers();renderReports();fillCustomerOptions();}
function renderDashboard(){const y=activeYear(),s=sums(y),opening=Number(settings?.opening_balance||0);$("totalIncome").textContent=fmt(s.income);$("totalExpense").textContent=fmt(s.expense);$("netResult").textContent=fmt(s.net);$("netResult").style.color=s.net>=0?"#15966a":"#d85d62";$("closingBalance").textContent=fmt(opening+s.net);
  const bars=MONTHS.map((m,i)=>{const items=s.list.filter(t=>Number(t.date.slice(5,7))===i+1);return {m,inc:items.filter(t=>t.type==="income").reduce((a,t)=>a+Number(t.amount),0),exp:items.filter(t=>t.type==="expense").reduce((a,t)=>a+Number(t.amount),0)}});const max=Math.max(1,...bars.flatMap(b=>[b.inc,b.exp]));$("monthlyChart").innerHTML=bars.map(b=>`<div class="month-col"><div class="bar income" title="Gelir ${fmt(b.inc)}" style="height:${Math.max(1,b.inc/max*100)}%"></div><div class="bar expense" title="Gider ${fmt(b.exp)}" style="height:${Math.max(1,b.exp/max*100)}%"></div><span class="month-label">${b.m.slice(0,3)}</span></div>`).join("");
  $("recentRows").innerHTML=transactions.slice(0,7).map(row=>`<tr><td>${esc(row.date)}</td><td><span class="pill ${row.type}">${row.type==="income"?"Gelir":"Gider"}</span></td><td>${esc(row.category)}</td><td>${esc(row.description||"—")}</td><td class="right amount">${fmt(row.amount)}</td></tr>`).join("")||emptyRow(5,"Henüz kayıt yok");}
function renderTransactions(){const y=Number($("filterYear").value||yearNow),type=$("filterType").value,q=$("filterSearch").value.toLocaleLowerCase("tr");const rows=transactions.filter(t=>Number(t.date.slice(0,4))===y&&(type==="all"||t.type===type)&&(`${t.category} ${t.description||""}`).toLocaleLowerCase("tr").includes(q));$("transactionRows").innerHTML=rows.map(t=>`<tr><td>${esc(t.date)}</td><td><span class="pill ${t.type}">${t.type==="income"?"Gelir":"Gider"}</span></td><td>${esc(t.category)}</td><td>${esc(t.payment_method||"—")}</td><td>${esc(t.description||"—")}</td><td class="right amount">${fmt(t.amount)}</td><td><div class="row-actions"><button class="mini-btn" data-edit="${t.id}">Düzenle</button><button class="mini-btn" data-delete="${t.id}">Sil</button></div></td></tr>`).join("")||emptyRow(7,"Bu filtrelerde kayıt bulunamadı");}
function renderCustomers(){$("customerRows").innerHTML=customers.map(c=>`<tr><td>${esc(c.name)}</td><td class="right amount">${fmt(c.balance||0)}</td><td class="right"><button class="mini-btn" data-customer-delete="${c.id}">Sil</button></td></tr>`).join("")||emptyRow(3,"Henüz cari eklenmedi");}
function renderReports(){const y=Number($("reportYear").value||yearNow),list=yearTransactions(y);let ti=0,te=0;const rows=MONTHS.map((m,i)=>{const a=list.filter(t=>Number(t.date.slice(5,7))===i+1);const inc=a.filter(t=>t.type==="income").reduce((v,t)=>v+Number(t.amount),0);const exp=a.filter(t=>t.type==="expense").reduce((v,t)=>v+Number(t.amount),0);ti+=inc;te+=exp;return `<tr><td>${m}</td><td class="right">${fmt(inc)}</td><td class="right">${fmt(exp)}</td><td class="right amount">${fmt(inc-exp)}</td></tr>`});$("reportRows").innerHTML=rows.join("");$("reportFoot").innerHTML=`<tr><th>YILLIK TOPLAM</th><th class="right">${fmt(ti)}</th><th class="right">${fmt(te)}</th><th class="right">${fmt(ti-te)}</th></tr>`;$("assetsValue").textContent=fmt(settings?.assets||0);$("liabilitiesValue").textContent=fmt(settings?.liabilities||0);$("equityValue").textContent=fmt(Number(settings?.assets||0)-Number(settings?.liabilities||0));}
function emptyRow(n,msg){return `<tr><td colspan="${n}" class="muted">${msg}</td></tr>`}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function fillCategories(type,selected=""){const el=$("txCategory");el.innerHTML=CATEGORIES[type].map(c=>`<option ${c===selected?"selected":""}>${esc(c)}</option>`).join("")}
function fillCustomerOptions(selected=""){$("txCustomer").innerHTML='<option value="">Cari seçilmedi</option>'+customers.map(c=>`<option value="${c.id}" ${c.id===selected?"selected":""}>${esc(c.name)}</option>`).join("")}
function openNewTransaction(){ $("transactionForm").reset();$("transactionId").value="";$("transactionDialogTitle").textContent="Yeni kayıt";$("txDate").value=new Date().toISOString().slice(0,10);fillCategories("income");fillCustomerOptions();$("transactionDialog").showModal()}
async function editTransaction(id){const t=transactions.find(x=>x.id===id);if(!t)return;$("transactionId").value=t.id;$("transactionDialogTitle").textContent="Kaydı düzenle";$("txType").value=t.type;fillCategories(t.type,t.category);$("txDate").value=t.date;$("txMethod").value=t.payment_method||"Diğer";$("txAmount").value=t.amount;$("txDescription").value=t.description||"";fillCustomerOptions(t.customer_id||"");$("transactionDialog").showModal()}
async function saveTransaction(e){e.preventDefault();const id=$("transactionId").value;const data={type:$("txType").value,date:$("txDate").value,category:$("txCategory").value,payment_method:$("txMethod").value,amount:Number($("txAmount").value),description:$("txDescription").value.trim()||null,customer_id:$("txCustomer").value||null,created_by:currentUser.id};const q=id?supabase.from("transactions").update(data).eq("id",id):supabase.from("transactions").insert(data);const {error}=await q;if(error){setMessage("transactionMessage",error.message,"error");return} $("transactionDialog").close();await loadAll();toast("Kayıt kaydedildi")}
async function deleteTransaction(id){if(!confirm("Bu finans kaydı silinsin mi?"))return;const {error}=await supabase.from("transactions").delete().eq("id",id);if(error)return toast(error.message);await loadAll();toast("Kayıt silindi")}
async function addCustomer(e){e.preventDefault();const name=$("customerName").value.trim();if(!name)return;const {error}=await supabase.from("customers").insert({name,balance:0,created_by:currentUser.id});if(error)return toast(error.message);$("customerDialog").close();$("customerForm").reset();await loadAll();toast("Cari eklendi")}
async function saveSettings(e){e.preventDefault();const y=Number($("settingsYear").value);const data={year:y,opening_balance:Number($("openingBalance").value||0),assets:Number($("assetsInput").value||0),liabilities:Number($("liabilitiesInput").value||0),updated_by:currentUser.id};const {error}=await supabase.from("year_settings").upsert(data,{onConflict:"year"});if(error)return toast(error.message);if(y===activeYear())settings=data;await loadAll();toast("Yıl ayarları kaydedildi")}
function exportCSV(){const y=Number($("reportYear").value||yearNow),rows=[["Tarih","Tür","Kategori","Ödeme/Tahsilat","Açıklama","Tutar (TRY)"],...yearTransactions(y).map(t=>[t.date,t.type==="income"?"Gelir":"Gider",t.category,t.payment_method||"",t.description||"",t.amount])];const csv="\uFEFF"+rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";")).join("\r\n");download(new Blob([csv],{type:"text/csv;charset=utf-8"}),`yenrows-finans-${y}.csv`)}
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


function bind(){

  document.querySelectorAll(".nav-item").forEach(b=>{
    b.onclick=()=>go(b.dataset.page);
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
      await loadCategories();
      await loadAll();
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

  // Gelir / gider türü değişince kategorileri yenile
  $("txType").onchange=()=>{
    fillCategories($("txType").value);
  };

  // Yeni cari ekleme
  $("addCustomerBtn").onclick=()=>{
    $("customerForm").reset();
    $("customerDialog").showModal();
  };

  $("customerForm").onsubmit=addCustomer;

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

  $("reportYear").onchange=renderReports;
  $("filterYear").onchange=renderTransactions;
  $("filterType").onchange=renderTransactions;
  $("filterSearch").oninput=renderTransactions;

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

    const cd=e.target.closest("[data-customer-delete]");
    if(cd && confirm("Cari hesap silinsin mi?")){
      supabase
        .from("customers")
        .delete()
        .eq("id",cd.dataset.customerDelete)
        .then(async r=>{
          if(r.error){
            toast(r.error.message);
          }else{
            await loadAll();
            toast("Cari silindi");
          }
        });
    }

  });

}

async function start(){
  if(!validConfig()){
    showLogin("Kurulum tamamlanmadı. README dosyasındaki Supabase ayarlarını uygulayın.");
    return;
  }

  supabase=createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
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
      await loadCategories();
      await loadAll();
      showApp();
    }catch(e){
      showLogin("Veriler yüklenemedi. Veri tabanı kurulumunu kontrol edin.");
    }
  }
}

start();
