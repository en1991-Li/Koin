/**
 * Koin 核心邏輯整合 - script.js
 */
document.addEventListener('DOMContentLoaded', () => {
    // 1. 初始化圖示
    if (typeof lucide !== 'undefined') lucide.createIcons();
    
    // 2. 更新日曆標題至當天完整日期 (YYYY/MM/DD)
    updateCalendarHeaderToToday(); 
    
    // 3. 初始頁面渲染
    renderAccountOverview(); 
    if (typeof renderProjectsPage === 'function') renderProjectsPage();

    // 預先載入當日明細
    renderDailyDetailsList();
    
    // 4. 預設首頁狀態與表單初始化
    showPage('page-overview');
    resetRecordFormButtons();
});

/**
 * 核心頁面切換
 */
function showPage(pageId, element) {
    const target = document.getElementById(pageId);
    if (!target) return;

    // 1. 切換頁面時，強制關閉畫面上殘留的所有彈窗 Modal
    document.querySelectorAll('.modal-overlay').forEach(m => {
        m.style.setProperty('display', 'none', 'important');
        m.classList.remove('active');
    });
    
    // 2. 切換 Page 顯示
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    target.classList.add('active');

    // 3. 處理導覽列 active 狀態
    document.querySelectorAll('.tab-item').forEach(tab => tab.classList.remove('active'));
    
    const fabElement = document.getElementById('main-fab');
    if (fabElement) fabElement.classList.remove('fab-active');

    if (element) {
        element.classList.add('active');
        if (element.classList.contains('tab-fab')) element.classList.add('fab-active');
    } else {
        const autoTab = document.querySelector(`.tab-bar [onclick*="${pageId}"]`);
        if (autoTab) autoTab.classList.add('active');
    }

    // 4. 更新 FAB 圖示
    const fabIcon = document.getElementById('fab-icon');
    if (fabIcon) {
        const iconName = (pageId === 'page-calendar' || pageId === 'page-add-record') ? 'plus' : 'layers';
        fabIcon.setAttribute('data-lucide', iconName);
    }

    if (pageId === 'page-trends') {
        if (typeof syncTrendsDateWithCurrent === 'function') {
            syncTrendsDateWithCurrent();
        }
        if (typeof refreshCurrentTrendsView === 'function') {
            refreshCurrentTrendsView();
        }
    }

    // 連動：切換至新增記錄頁時初始化商家快捷列與標籤狀態
    if (pageId === 'page-add-record') {
        if (typeof resetMerchantAndTagsState === 'function') {
            resetMerchantAndTagsState();
        }
    }
    
    // 連動：切換至日曆頁時自動更新當天標題與當天明細
    if (pageId === 'page-calendar') {
        updateCalendarHeaderToToday();
        if (typeof renderDailyDetailsList === 'function') {
            renderDailyDetailsList();
        }
    }

    // 連動：切換至新增帳戶頁時動態重置帳單週期
    if (pageId === 'page-add-account') {
        const cycleSlider = document.getElementById('cycle-slider');
        if (cycleSlider) cycleSlider.value = 31;
        const cycleDisplay = document.getElementById('main-cycle-display');
        if (cycleDisplay) {
            cycleDisplay.innerHTML = `每月月底 <i data-lucide="chevron-right" class="s-icon"></i>`;
        }
    }

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// 全域狀態變數
let currentActiveAccountIndex = null;
let isAmountHidden = false; 
let currentViewingRecordId = null;

// 動態取得今天日期字串 (YYYY/MM/DD)
const _now = new Date();
const _curYear = _now.getFullYear();
const _curMonth = String(_now.getMonth() + 1).padStart(2, '0');
const _curDay = String(_now.getDate()).padStart(2, '0');
const _todayStr = `${_curYear}/${_curMonth}/${_curDay}`;

let recordState = {
    type: '支出',
    currentInput: '0',    
    prevInput: '0',       
    operator: null,       
    isCalculated: false,  
    account: '錢包',
    project: '生活開銷',
    date: _todayStr,
    time: '12:00',
    advType: 'single'     
};

// 10 大主分類與所有子分類圖示、主分類名稱、背景漸層對照字典
const categoryMetaMap = {
    // 飲食
    '飲食': { parent: '飲食', icon: 'utensils', bgClass: 'i-eat' },
    '早餐': { parent: '飲食', icon: 'croissant', bgClass: 'i-eat' },
    '午餐': { parent: '飲食', icon: 'salad', bgClass: 'i-eat' },
    '晚餐': { parent: '飲食', icon: 'soup', bgClass: 'i-eat' },
    '點心': { parent: '飲食', icon: 'cookie', bgClass: 'i-eat' },
    '飲料': { parent: '飲食', icon: 'cup-soda', bgClass: 'i-eat' },
    '酒類': { parent: '飲食', icon: 'beer', bgClass: 'i-eat' },
    '水果': { parent: '飲食', icon: 'grape', bgClass: 'i-eat' },
    '宵夜': { parent: '飲食', icon: 'pizza', bgClass: 'i-eat' },
    '礦泉水': { parent: '飲食', icon: 'glass-water', bgClass: 'i-eat' },

    // 交通
    '交通': { parent: '交通', icon: 'car', bgClass: 'i-transport' },
    '加油費': { parent: '交通', icon: 'fuel', bgClass: 'i-transport' },
    '停車費': { parent: '交通', icon: 'square-parking', bgClass: 'i-transport' },
    '火車': { parent: '交通', icon: 'train-front', bgClass: 'i-transport' },
    '公車': { parent: '交通', icon: 'bus-front', bgClass: 'i-transport' },
    '捷運': { parent: '交通', icon: 'train-front-tunnel', bgClass: 'i-transport' },
    '悠遊卡': { parent: '交通', icon: 'credit-card', bgClass: 'i-transport' },
    '汽車': { parent: '交通', icon: 'car-front', bgClass: 'i-transport' },
    '計程車': { parent: '交通', icon: 'car-taxi-front', bgClass: 'i-transport' },
    '摩托車': { parent: '交通', icon: 'motorbike', bgClass: 'i-transport' },
    '單車': { parent: '交通', icon: 'bike', bgClass: 'i-transport' },
    '機票': { parent: '交通', icon: 'plane', bgClass: 'i-transport' },
    '船票': { parent: '交通', icon: 'ship', bgClass: 'i-transport' },

    // 購物
    '購物': { parent: '購物', icon: 'shopping-bag', bgClass: 'i-shopping' },
    '蝦皮購物': { parent: '購物', icon: 'shopping-bag', bgClass: 'i-shopping' },
    'momo購物': { parent: '購物', icon: 'shopping-bag', bgClass: 'i-shopping' },
    'PChome24h': { parent: '購物', icon: 'shopping-bag', bgClass: 'i-shopping' },
    '市場': { parent: '購物', icon: 'shopping-cart', bgClass: 'i-shopping' },
    '衣物': { parent: '購物', icon: 'shirt', bgClass: 'i-shopping' },
    '鞋子': { parent: '購物', icon: 'sport-shoe', bgClass: 'i-shopping' },
    '配件': { parent: '購物', icon: 'glasses', bgClass: 'i-shopping' },
    '包包': { parent: '購物', icon: 'handbag', bgClass: 'i-shopping' },
    '美妝保養': { parent: '購物', icon: 'mirror-round', bgClass: 'i-shopping' },
    '精品': { parent: '購物', icon: 'gem', bgClass: 'i-shopping' },
    '禮物': { parent: '購物', icon: 'gift', bgClass: 'i-shopping' },
    '電子產品': { parent: '購物', icon: 'laptop', bgClass: 'i-shopping' },
    '應用軟體': { parent: '購物', icon: 'app-window', bgClass: 'i-shopping' },
    'UNIQLO': { parent: '購物', icon: 'shirt', bgClass: 'i-shopping' },
    'NET': { parent: '購物', icon: 'shirt', bgClass: 'i-shopping' },

    // 娛樂
    '娛樂': { parent: '娛樂', icon: 'party-popper', bgClass: 'i-entertainment' },
    '手遊': { parent: '娛樂', icon: 'gamepad-2', bgClass: 'i-entertainment' },
    '音樂': { parent: '娛樂', icon: 'music', bgClass: 'i-entertainment' },
    'Netflix': { parent: '娛樂', icon: 'monitor-play', bgClass: 'i-entertainment' },
    '電影': { parent: '娛樂', icon: 'clapperboard', bgClass: 'i-entertainment' },
    '遊樂園': { parent: '娛樂', icon: 'roller-coaster', bgClass: 'i-entertainment' },
    '展覽': { parent: '娛樂', icon: 'landmark', bgClass: 'i-entertainment' },
    '運動': { parent: '娛樂', icon: 'dumbbell', bgClass: 'i-entertainment' },

    // 個人
    '個人': { parent: '個人', icon: 'user', bgClass: 'i-personal' },
    '社交': { parent: '個人', icon: 'handshake', bgClass: 'i-personal' },
    '電信費': { parent: '個人', icon: 'phone', bgClass: 'i-personal' },
    '借款': { parent: '個人', icon: 'coins', bgClass: 'i-personal' },
    '投資': { parent: '個人', icon: 'trending-up', bgClass: 'i-personal' },
    '稅金': { parent: '個人', icon: 'circle-dollar-sign', bgClass: 'i-personal' },
    '保險': { parent: '個人', icon: 'shield-check', bgClass: 'i-personal' },
    '捐款': { parent: '個人', icon: 'hand-heart', bgClass: 'i-personal' },
    '寵物': { parent: '個人', icon: 'dog', bgClass: 'i-personal' },
    '彩券': { parent: '個人', icon: 'receipt', bgClass: 'i-personal' },

    // 醫療
    '醫療': { parent: '醫療', icon: 'stethoscope', bgClass: 'i-medical' },
    '門診': { parent: '醫療', icon: 'stethoscope', bgClass: 'i-medical' },
    '藥品': { parent: '醫療', icon: 'pill', bgClass: 'i-medical' },
    '醫療用品': { parent: '醫療', icon: 'briefcase-medical', bgClass: 'i-medical' },
    '打針': { parent: '醫療', icon: 'syringe', bgClass: 'i-medical' },
    '住院': { parent: '醫療', icon: 'bed-single', bgClass: 'i-medical' },
    '手術': { parent: '醫療', icon: 'slice', bgClass: 'i-medical' },
    '健康檢查': { parent: '醫療', icon: 'clipboard-plus', bgClass: 'i-medical' },

    // 家居
    '家居': { parent: '家居', icon: 'home', bgClass: 'i-home' },
    '日常用品': { parent: '家居', icon: 'soap-dispenser-droplet', bgClass: 'i-home' },
    '水費': { parent: '家居', icon: 'droplets', bgClass: 'i-home' },
    '電費': { parent: '家居', icon: 'zap', bgClass: 'i-home' },
    '燃料費': { parent: '家居', icon: 'flame', bgClass: 'i-home' },
    '電話費': { parent: '家居', icon: 'phone-call', bgClass: 'i-home' },
    '網路費': { parent: '家居', icon: 'house-wifi', bgClass: 'i-home' },
    '房租': { parent: '家居', icon: 'building', bgClass: 'i-home' },
    '洗衣費': { parent: '家居', icon: 'washing-machine', bgClass: 'i-home' },
    '修繕費': { parent: '家居', icon: 'wrench', bgClass: 'i-home' },
    '家具': { parent: '家居', icon: 'sofa', bgClass: 'i-home' },
    '訂閱': { parent: '家居', icon: 'newspaper', bgClass: 'i-home' },
    '家電': { parent: '家居', icon: 'tv', bgClass: 'i-home' },
    '全聯': { parent: '家居', icon: 'store', bgClass: 'i-home' },
    '屈臣氏': { parent: '家居', icon: 'store', bgClass: 'i-home' },
    '康是美': { parent: '家居', icon: 'store', bgClass: 'i-home' },

    // 家庭
    '家庭': { parent: '家庭', icon: 'users', bgClass: 'i-family' },
    '生活費': { parent: '家庭', icon: 'wallet-minimal', bgClass: 'i-family' },
    '教育': { parent: '家庭', icon: 'graduation-cap', bgClass: 'i-family' },
    '看護': { parent: '家庭', icon: 'person-standing', bgClass: 'i-family' },
    '玩具': { parent: '家庭', icon: 'toy-brick', bgClass: 'i-family' },
    '才藝': { parent: '家庭', icon: 'palette', bgClass: 'i-family' },

    // 生活
    '生活': { parent: '生活', icon: 'coffee', bgClass: 'i-life' },
    '美容美髮': { parent: '生活', icon: 'scissors', bgClass: 'i-life' },
    '住宿': { parent: '生活', icon: 'hotel', bgClass: 'i-life' },
    '旅行': { parent: '生活', icon: 'tree-palm', bgClass: 'i-life' },
    '派對': { parent: '生活', icon: 'wine', bgClass: 'i-life' },

    // 學習
    '學習': { parent: '學習', icon: 'book', bgClass: 'i-learn' },
    '書籍': { parent: '學習', icon: 'book-open-text', bgClass: 'i-learn' },
    '課程': { parent: '學習', icon: 'presentation', bgClass: 'i-learn' },
    '教材': { parent: '學習', icon: 'book-marked', bgClass: 'i-learn' },
    '證書': { parent: '學習', icon: 'book-user', bgClass: 'i-learn' },
    '探索': { parent: '學習', icon: 'compass', bgClass: 'i-learn' },
    '文具': { parent: '學習', icon: 'pen-ruler', bgClass: 'i-learn' },
    '考試': { parent: '學習', icon: 'book-open-check', bgClass: 'i-learn' },
    '金石堂': { parent: '學習', icon: 'book-open', bgClass: 'i-learn' },
    '博客來': { parent: '學習', icon: 'book-open', bgClass: 'i-learn' },

    // 收入
    '薪水': { parent: '收入', icon: 'dollar-sign', bgClass: 'i-income-gold' },
    '獎金': { parent: '收入', icon: 'circle-dollar-sign', bgClass: 'i-income-gold' },
    '收款': { parent: '收入', icon: 'hand-coins', bgClass: 'i-income-gold' },
    '利息': { parent: '收入', icon: 'landmark', bgClass: 'i-income-gold' },
    '消費回饋': { parent: '收入', icon: 'credit-card', bgClass: 'i-income-gold' },
    '零用錢': { parent: '收入', icon: 'circle-dollar-sign', bgClass: 'i-income-gold' },
    '發票': { parent: '收入', icon: 'receipt', bgClass: 'i-income-gold' },
    '補助': { parent: '收入', icon: 'building-2', bgClass: 'i-income-gold' }
};

/**
 * 帳戶總覽列表排版
 */
function renderAccountOverview() {
    const listContainer = document.getElementById('account-list');
    if (!listContainer) return;

    const savedAccounts = JSON.parse(localStorage.getItem('koin_accounts')) || [
        { name: '錢包', amount: 0, group: '現金', isCredit: false, id: 1 }
    ];
    listContainer.innerHTML = ''; 

    let totalBalance = 0;
    let totalAssets = 0;
    let totalDebts = 0;

    const groups = { 
        '現金': { accounts: [], subtotal: 0 }, 
        '銀行': { accounts: [], subtotal: 0 }, 
        '信用卡': { accounts: [], subtotal: 0 }, 
        '其他': { accounts: [], subtotal: 0 } 
    };

    savedAccounts.forEach((acc, index) => {
        const amount = parseFloat(acc.amount) || 0;
        if (acc.isCredit) {
            totalDebts += Math.abs(amount);
            totalBalance -= Math.abs(amount);
        } else {
            totalAssets += amount;
            totalBalance += amount;
        }

        let category = '其他';
        if (acc.group.includes('現金')) category = '現金';
        else if (acc.group.includes('銀行')) category = '銀行';
        else if (acc.group.includes('信用卡')) category = '信用卡';

        if (!groups[category]) groups[category] = { accounts: [], subtotal: 0 };
        groups[category].accounts.push({ ...acc, originalIndex: index });
        groups[category].subtotal += acc.isCredit ? -Math.abs(amount) : amount;
    });

    for (const [groupName, data] of Object.entries(groups)) {
        if (data.accounts.length === 0) continue;

        const groupHeaderHTML = `
            <div class="account-group-header" style="display:flex; justify-content:space-between; padding:15px 4px 10px 4px; color:#ffffff; font-size:14px; font-weight:700;">
                <span>－ ${groupName} (${data.accounts.length})</span>
                <span class="amount-val ${data.subtotal < 0 ? 'text-red' : ''}" data-value="${data.subtotal}" style="color: #ffffff; font-weight: 600;">
                    ${data.subtotal < 0 ? '-' : '+'}${Math.abs(data.subtotal).toLocaleString()}
                </span>
            </div>
        `;
        listContainer.insertAdjacentHTML('beforeend', groupHeaderHTML);

        let accountsCardHTML = `<div class="form-group" style="background: #1c1c28; border-radius: 20px; padding: 0 16px; margin-bottom: 15px; border: 1px solid rgba(255,255,255,0.03);">`;

        data.accounts.forEach((acc, idx) => {
            const amount = parseFloat(acc.amount) || 0;
            const isLastItems = (idx === data.accounts.length - 1);
            
            accountsCardHTML += `
                <div class="form-row" style="display: flex; justify-content: space-between; align-items: center; padding: 16px 0; border-bottom: ${isLastItems ? 'none' : '1px solid rgba(255,255,255,0.05)'}; cursor: pointer;" onclick="openAccountDetail(${acc.originalIndex})">
                    <div style="display:flex; align-items:center; gap:14px;">
                        <div style="background:#2c2c3e; width: 44px; height: 44px; border-radius:12px; display:flex; align-items:center; justify-content:center;">
                            <i data-lucide="${acc.isCredit ? 'credit-card' : 'wallet'}" style="width:22px; height:22px; color:#ffffff;"></i>
                        </div>
                        <span style="font-size:16px; font-weight:600; color:#ffffff;">${acc.name}</span>
                    </div>
                    <span class="amount-val ${acc.isCredit ? 'text-red' : 'text-green'}" style="font-weight:700; font-size:17px;" data-value="${acc.isCredit ? -Math.abs(amount) : amount}">
                        ${acc.isCredit ? '-' : ''}${Math.abs(amount).toLocaleString()}
                    </span>
                </div>
            `;
        });

        accountsCardHTML += `</div>`;
        listContainer.insertAdjacentHTML('beforeend', accountsCardHTML);
    }

    if (document.getElementById('total-balance')) document.getElementById('total-balance').setAttribute('data-value', totalBalance);
    if (document.getElementById('total-assets')) document.getElementById('total-assets').setAttribute('data-value', totalAssets);
    if (document.getElementById('total-debts')) document.getElementById('total-debts').setAttribute('data-value', totalDebts);

    updateAmountDisplay();
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

/**
 * 切換眼睛隱藏狀態
 */
function toggleAmountVisibility() {
    isAmountHidden = !isAmountHidden;
    
    const eyeIcon = document.getElementById('eye-toggle');
    if (eyeIcon) {
        eyeIcon.setAttribute('data-lucide', isAmountHidden ? 'eye-off' : 'eye');
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }
    updateAmountDisplay();
}

/**
 * 支出子分類網格切換核心
 */
function changeSubGrid(target) {
    const expenseGrid = document.getElementById('grid-expense');
    const eatGrid = document.getElementById('grid-expense-eat');
    const transportGrid = document.getElementById('grid-expense-transport');
    const entertainmentGrid = document.getElementById('grid-expense-entertainment');
    const shoppingGrid = document.getElementById('grid-expense-shopping');
    const personalGrid = document.getElementById('grid-expense-personal');
    const medicalGrid = document.getElementById('grid-expense-medical');
    const homeGrid = document.getElementById('grid-expense-home');
    const familyGrid = document.getElementById('grid-expense-family');
    const lifeGrid = document.getElementById('grid-expense-life');
    const learnGrid = document.getElementById('grid-expense-learn');
    
    if (!expenseGrid || !eatGrid || !transportGrid || !entertainmentGrid || !shoppingGrid || !personalGrid || !medicalGrid || !homeGrid || !familyGrid || !lifeGrid || !learnGrid) return;

    expenseGrid.classList.remove('active');
    eatGrid.classList.remove('active');
    transportGrid.classList.remove('active');
    entertainmentGrid.classList.remove('active');
    shoppingGrid.classList.remove('active');
    personalGrid.classList.remove('active');
    medicalGrid.classList.remove('active');
    homeGrid.classList.remove('active');
    familyGrid.classList.remove('active');
    lifeGrid.classList.remove('active');
    learnGrid.classList.remove('active');

    if (target === 'eat') eatGrid.classList.add('active');
    else if (target === 'transport') transportGrid.classList.add('active');
    else if (target === 'entertainment') entertainmentGrid.classList.add('active');
    else if (target === 'shopping') shoppingGrid.classList.add('active');
    else if (target === 'personal') personalGrid.classList.add('active');
    else if (target === 'medical') medicalGrid.classList.add('active');
    else if (target === 'home') homeGrid.classList.add('active');
    else if (target === 'family') familyGrid.classList.add('active');
    else if (target === 'life') lifeGrid.classList.add('active');
    else if (target === 'learn') learnGrid.classList.add('active');
    else if (target === 'main-expense') expenseGrid.classList.add('active');

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

/**
 * 點擊分類圖標後，展示卡片並開啟計算機
 */
function selectCategory(categoryName, parentType) {
    if (typeof recordState !== 'undefined') {
        recordState.category = categoryName;
    }
    
    const cleanCategory = String(categoryName || '').trim();
    const meta = categoryMetaMap[cleanCategory] || { parent: '其他', icon: 'tag', bgClass: 'i-income-gold' };
    let iconName = meta.icon;

    const cardName = document.getElementById('selected-card-name');
    const cardIcon = document.getElementById('selected-card-icon');
    const cardAmountSub = document.getElementById('selected-card-amount-sub');
    const cardIconWrapper = document.getElementById('selected-card-icon-wrapper');

    if (cardName) cardName.innerText = cleanCategory;
    if (cardIcon) {
        cardIcon.setAttribute('data-lucide', iconName);
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }

    if (cardAmountSub) {
        if (parentType === 'income') {
            cardAmountSub.innerText = '+$0';
            cardAmountSub.className = 'text-green';
            if (cardIconWrapper) cardIconWrapper.className = 'cate-icon-wrapper i-income-gold';
        } else {
            cardAmountSub.innerText = '$0';
            cardAmountSub.className = 'text-red';
            if (cardIconWrapper) cardIconWrapper.className = `cate-icon-wrapper ${meta.bgClass}`;
        }
    }

    const gridIds = [
        'grid-expense', 'grid-income', 'grid-transfer', 'grid-receivable', 'grid-payable',
        'grid-expense-eat', 'grid-expense-transport', 'grid-expense-entertainment',
        'grid-expense-shopping', 'grid-expense-personal', 'grid-expense-medical',
        'grid-expense-home', 'grid-expense-family', 'grid-expense-life', 'grid-expense-learn'
    ];
    gridIds.forEach(id => {
        const g = document.getElementById(id);
        if (g) g.classList.remove('active');
    });

    const cardZone = document.getElementById('selected-category-card-zone');
    if (cardZone) cardZone.classList.add('show-card');

    toggleCalculator(true);
}

/**
 * 計算機引擎 (新增記錄頁專用算式記憶字串，與調整餘額計算機採用相同運算核心)
 */
let recordCalcExpression = '';

/**
 * 開啟或關閉新增記錄頁底部計算機
 */
function toggleCalculator(show) {
    const calcEl = document.getElementById('inline-calculator');
    if (!calcEl) return;

    if (show) {
        // 開啟時若目前顯示非 0 數字，同步載入算式字串以便繼續加減乘除
        const displayEl = document.getElementById('record-amount-display');
        const curText = displayEl ? displayEl.innerText.replace(/,/g, '').trim() : '0';
        if (recordCalcExpression === '' && curText !== '0' && curText !== '') {
            recordCalcExpression = curText;
        }
        calcEl.style.display = 'block';
        if (typeof lucide !== 'undefined') lucide.createIcons();
    } else {
        calcEl.style.display = 'none';
    }
}

/**
 * 新增記錄頁計算機按鍵處理 (與調整餘額頁 pressAdjCalc 邏輯完全一致)
 */
function pressCalc(key) {
    const operators = ['+', '-', '×', '÷'];

    if (key === 'C') {
        recordCalcExpression = '';
    } else if (key === 'backspace') {
        recordCalcExpression = recordCalcExpression.slice(0, -1);
    } else if (key === 'eval') {
        const evaluated = evaluateAdjExpression(recordCalcExpression);
        if (evaluated !== null) {
            recordCalcExpression = String(Math.max(0, evaluated));
        }
    } else if (key === 'done') {
        const evaluated = evaluateAdjExpression(recordCalcExpression);
        const finalVal = (evaluated !== null) ? Math.max(0, evaluated) : 0;
        recordCalcExpression = finalVal > 0 ? String(finalVal) : '';
        updateRecordCalcDisplay();
        toggleCalculator(false);
        return;
    } else if (operators.includes(key)) {
        if (recordCalcExpression === '') {
            return; // 新增記帳金額不以負號開頭
        }
        const lastChar = recordCalcExpression.slice(-1);
        if (operators.includes(lastChar)) {
            recordCalcExpression = recordCalcExpression.slice(0, -1) + key;
        } else {
            recordCalcExpression += key;
        }
    } else if (key === '.') {
        const parts = recordCalcExpression.split(/[+\-×÷]/);
        const lastNum = parts[parts.length - 1];
        if (!lastNum.includes('.')) {
            recordCalcExpression += (lastNum === '' ? '0.' : '.');
        }
    } else {
        // 數字 0~9 或 00
        if (recordCalcExpression === '0' && (key === '0' || key === '00')) return;
        if (recordCalcExpression === '0' && key !== '0' && key !== '00') {
            recordCalcExpression = key;
        } else {
            recordCalcExpression += key;
        }
    }

    updateRecordCalcDisplay();
}

/**
 * 即時更新新增記錄頁的金額顯示區與上方已選分類卡片金額
 */
function updateRecordCalcDisplay() {
    const displayEl = document.getElementById('record-amount-display');
    const opIndicator = document.getElementById('calc-operator-indicator');
    const subAmountEl = document.getElementById('selected-card-amount-sub');
    const isIncome = (recordState.type === '收入' || recordState.type === '應收款項');

    if (!displayEl) return;

    if (recordCalcExpression === '') {
        displayEl.innerText = '0';
        if (opIndicator) opIndicator.innerText = '';
        if (subAmountEl) subAmountEl.innerText = `${isIncome ? '+' : ''}$0`;
        return;
    }

    // 若為純數字則加上千分位逗號；若為四則算式則完整顯示算式
    if (/^\d+(\.\d+)?$/.test(recordCalcExpression)) {
        const num = parseFloat(recordCalcExpression);
        const hasTrailingDot = recordCalcExpression.endsWith('.');
        displayEl.innerText = num.toLocaleString() + (hasTrailingDot ? '.' : '');
        if (opIndicator) opIndicator.innerText = '';
    } else {
        displayEl.innerText = recordCalcExpression;
        if (opIndicator) opIndicator.innerText = '';
    }

    // 同步即時更新上方「已選分類卡片」的金額預覽
    const evaluated = evaluateAdjExpression(recordCalcExpression);
    const previewVal = (evaluated !== null) ? Math.max(0, evaluated) : 0;
    if (subAmountEl) {
        subAmountEl.innerText = `${isIncome ? '+' : ''}$${previewVal.toLocaleString()}`;
    }
}

function resetCategorySelection() {
    const cardZone = document.getElementById('selected-category-card-zone');
    if (cardZone) cardZone.classList.remove('show-card');

    const currentType = recordState.type || '支出';
    const activeTab = document.querySelector('#record-type-tabs span.active');
    
    setRecordType(currentType, activeTab);
    toggleCalculator(false);
}

/**
 * 儲存記帳資料 (支援儲存時自動結算未按等號的四則算式)
 */
function saveRecord() {
    const amountDisplay = document.getElementById('record-amount-display');
    const evalAmt = evaluateAdjExpression(recordCalcExpression);
    const amount = evalAmt !== null
        ? Math.max(0, evalAmt)
        : (amountDisplay ? (parseFloat(amountDisplay.innerText.replace(/,/g, '')) || 0) : 0);

    if (amount <= 0) {
        alert('請輸入大於 0 的金額！');
        return;
    }

    const noteInput = document.getElementById('record-note');
    const note = noteInput ? noteInput.value.trim() : '';

    const currentAccountName = recordState.account || '錢包';
    const currentRecordType = recordState.type || '支出';
    const currentCategory = recordState.category || '未分類';

    let localAccounts = JSON.parse(localStorage.getItem('koin_accounts')) || [
        { name: '錢包', amount: 0, group: '現金', isCredit: false, id: 1 }
    ];
    let targetAccount = localAccounts.find(acc => acc.name === currentAccountName);
    
    if (targetAccount) {
        if (currentRecordType === '支出' || currentRecordType === '應付款項') {
            targetAccount.amount = (parseFloat(targetAccount.amount) || 0) - amount;
        } else if (currentRecordType === '收入' || currentRecordType === '應收款項') {
            targetAccount.amount = (parseFloat(targetAccount.amount) || 0) + amount;
        }
        localStorage.setItem('koin_accounts', JSON.stringify(localAccounts));
    }

    const newRecord = {
        id: Date.now(),
        type: currentRecordType,
        category: currentCategory,
        amount: amount,
        account: currentAccountName,
        project: recordState.project || '生活開銷',
        date: recordState.date || _todayStr,
        time: recordState.time || '12:00',
        note: note,
        merchant: selectedRecordMerchant || '',
        tags: [...selectedRecordTags],
        advType: recordState.advType || 'single' // 寫入進階設定狀態
    };
    
    let localRecords = JSON.parse(localStorage.getItem('koin_records')) || [];
    localRecords.push(newRecord);
    localStorage.setItem('koin_records', JSON.stringify(localRecords));

    if (noteInput) noteInput.value = '';
    if (amountDisplay) amountDisplay.innerText = '0';
    
    recordCalcExpression = '';
    recordState.currentInput = '0';
    recordState.prevInput = '0';
    recordState.operator = null;
    const indicator = document.getElementById('calc-operator-indicator');
    if (indicator) indicator.innerText = '';
    
    if (typeof changeSubGrid === 'function') {
        changeSubGrid('main-expense'); 
    }

    resetMerchantAndTagsState();
    showPage('page-calendar'); 
    renderAccountOverview();
    resetCategorySelection();
    renderDailyDetailsList();
    resetRecordFormButtons();
}

function updateAmountDisplay() {
    const amountElements = document.querySelectorAll('.amount-val');
    
    amountElements.forEach(el => {
        const rawValue = parseFloat(el.getAttribute('data-value')) || 0;
        
        if (isAmountHidden) {
            el.innerText = '••••••';
        } else {
            if (el.id === 'total-balance' || el.id === 'total-assets' || el.id === 'total-debts') {
                el.innerText = Math.abs(rawValue).toLocaleString();
            } else {
                const prefix = rawValue < 0 ? '-' : (el.parentNode.classList.contains('account-group-header') ? '+' : '');
                el.innerText = `${prefix}${Math.abs(rawValue).toLocaleString()}`;
            }
        }
    });
}

// 帳戶明細頁狀態管理
let currentAccountDetailPeriodOffset = 0; // 0 = 當期, -1 = 上期, 1 = 下一期
let currentAccountDetailSortOrder = 'desc'; // 'desc' (新到舊 ▽) | 'asc' (舊到新 △)

/**
 * 依據結帳日與期數偏移量，計算帳戶明細的起訖時間邊界
 */
function getAccountPeriodBounds(cycleVal = 31, periodOffset = 0) {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;
    const curDay = now.getDate();
    const pad = (n) => String(n).padStart(2, '0');
    const val = parseInt(cycleVal, 10) || 31;

    let startDate, endDate;

    if (val === 31) {
        startDate = new Date(curYear, (curMonth - 1) + periodOffset, 1);
        endDate = new Date(curYear, curMonth + periodOffset, 0);
    } else {
        const baseOffset = (curDay <= val ? -1 : 0) + periodOffset;
        const startM = (curMonth - 1) + baseOffset;
        const maxStartDay = new Date(curYear, startM + 1, 0).getDate();
        startDate = new Date(curYear, startM, Math.min(val, maxStartDay));

        const endM = startM + 1;
        const maxEndDay = new Date(curYear, endM + 1, 0).getDate();
        endDate = new Date(curYear, endM, Math.min(val, maxEndDay));
    }

    startDate.setHours(0, 0, 0, 0);
    endDate.setHours(23, 59, 59, 999);

    const sStr = `${startDate.getFullYear()}/${pad(startDate.getMonth() + 1)}/${pad(startDate.getDate())}`;
    const eStr = `${endDate.getFullYear()}/${pad(endDate.getMonth() + 1)}/${pad(endDate.getDate())}`;

    return {
        label: `${sStr} － ${eStr}`,
        startDate,
        endDate
    };
}

/**
 * 開啟帳戶明細頁
 */
// 帳戶資訊編輯模式暫存狀態
let _isEditingAccountInfo = false;
let _infoEditState = {
    group: '現金',
    cycleDay: 31,
    dueDateMode: 'fixed',
    dueDateDay: 1,
    dueDateText: '尚未設定',
    isShareLimit: false,
    shareLimitWith: ''
};

function openAccountDetail(index) {
    const savedAccounts = JSON.parse(localStorage.getItem('koin_accounts')) || [];
    const acc = savedAccounts[index];
    if (!acc) return;

    currentActiveAccountIndex = index;
    currentAccountDetailPeriodOffset = 0;
    currentAccountDetailSortOrder = 'desc';

    document.getElementById('detail-acc-name').innerText = acc.name;
    const displayAmount = acc.isCredit ? `-${Math.abs(acc.amount).toLocaleString()}` : acc.amount.toLocaleString();
    const amountEl = document.getElementById('detail-acc-amount');
    if (amountEl) {
        amountEl.innerText = displayAmount;
        amountEl.className = acc.isCredit ? 'amount text-red' : 'amount text-green';
    }

    // 同步初始化「帳戶資訊」編輯暫存狀態
    _infoEditState = {
        group: acc.group || '現金',
        cycleDay: parseInt(acc.cycleDay, 10) || 31,
        dueDateMode: acc.dueDateMode || 'fixed',
        dueDateDay: parseInt(acc.dueDateDay, 10) || 1,
        dueDateText: acc.dueDateText || '尚未設定',
        isShareLimit: !!acc.isShareLimit,
        shareLimitWith: acc.shareLimitWith || ''
    };

    // 反填所有可編輯欄位
    const nameInput = document.getElementById('info-name-input');
    const groupEl = document.getElementById('info-group');
    const initInput = document.getElementById('info-initial-input');
    const cycleEl = document.getElementById('info-cycle');
    const creditCk = document.getElementById('info-is-credit');
    const infoCreditExtra = document.getElementById('info-credit-extra');
    const dueEl = document.getElementById('info-due-date');
    const limitInput = document.getElementById('info-credit-limit-input');
    const shareCk = document.getElementById('info-share-limit');
    const shareRow = document.getElementById('info-share-limit-target-row');
    const shareTargetEl = document.getElementById('info-share-limit-target');

    if (nameInput) nameInput.value = acc.name || '';
    if (groupEl) groupEl.innerHTML = `${_infoEditState.group} <i data-lucide="chevron-right" class="s-icon"></i>`;
    if (initInput) initInput.value = parseFloat(acc.initialAmount) || 0;
    if (cycleEl) cycleEl.innerHTML = `${getAccountCycleRange(_infoEditState.cycleDay)} <i data-lucide="chevron-right" class="s-icon"></i>`;
    if (creditCk) creditCk.checked = !!acc.isCredit;
    if (infoCreditExtra) infoCreditExtra.style.display = acc.isCredit ? 'block' : 'none';

    if (dueEl) dueEl.innerHTML = `${_infoEditState.dueDateText} <i data-lucide="chevron-right" class="s-icon"></i>`;
    if (limitInput) {
        limitInput.value = acc.creditLimit || '';
        limitInput.disabled = _infoEditState.isShareLimit;
        limitInput.placeholder = _infoEditState.isShareLimit ? '依共用對象額度' : '例如 80000';
    }
    if (shareCk) shareCk.checked = _infoEditState.isShareLimit;
    if (shareRow) shareRow.style.display = _infoEditState.isShareLimit ? 'flex' : 'none';
    if (shareTargetEl) {
        shareTargetEl.innerHTML = `${_infoEditState.shareLimitWith || '選擇信用帳戶'} <i data-lucide="chevron-right" class="s-icon"></i>`;
    }

    switchDetailTab(0);
    renderAccountDetailTransactions();
    showPage('page-account-detail');
}

function changeAccountDetailPeriod(dir) {
    currentAccountDetailPeriodOffset += dir;
    renderAccountDetailTransactions();
}

function toggleAccountDetailSort() {
    currentAccountDetailSortOrder = (currentAccountDetailSortOrder === 'desc') ? 'asc' : 'desc';
    const arrowEl = document.getElementById('acc-detail-sort-arrow');
    if (arrowEl) arrowEl.innerText = currentAccountDetailSortOrder === 'desc' ? '▽' : '△';
    renderAccountDetailTransactions();
}

function quickAddRecordForCurrentAccount() {
    const savedAccounts = JSON.parse(localStorage.getItem('koin_accounts')) || [];
    const acc = savedAccounts[currentActiveAccountIndex];
    resetRecordFormButtons();
    if (acc && typeof recordState !== 'undefined') {
        recordState.account = acc.name;
        const btnAcc = document.getElementById('btn-select-account');
        if (btnAcc) btnAcc.innerText = acc.name;
    }
    showPage('page-add-record');
}

/**
 * 渲染帳戶明細頁的「交易明細」完整視圖（統計條 + 餘額走勢圖 + 逐筆結餘清單）
 */
function renderAccountDetailTransactions() {
    const savedAccounts = JSON.parse(localStorage.getItem('koin_accounts')) || [];
    const acc = savedAccounts[currentActiveAccountIndex];
    if (!acc) return;

    const bounds = getAccountPeriodBounds(acc.cycleDay || 31, currentAccountDetailPeriodOffset);
    const rangeEl = document.getElementById('acc-detail-date-range');
    if (rangeEl) rangeEl.innerText = bounds.label;

    const allRecords = JSON.parse(localStorage.getItem('koin_records')) || [];
    const parseRecTime = (r) => {
        const dStr = (r.date || '').replace(/-/g, '/');
        const tStr = r.time || '00:00';
        return new Date(`${dStr} ${tStr}`).getTime() || 0;
    };

    // 1. 取得該帳戶「全部歷史紀錄」並依時間正序排列，精準計算每一筆交易當下的帳戶結餘 (Running Balance)
    const accAllRecords = allRecords
        .filter(r => (r.account || '錢包') === acc.name)
        .sort((a, b) => parseRecTime(a) - parseRecTime(b) || (a.id - b.id));

    let runningBal = parseFloat(acc.initialAmount) || 0;
    if (acc.isCredit && runningBal > 0) runningBal = -runningBal;

    const balanceSnapshotMap = {};
    accAllRecords.forEach(r => {
        const amt = parseFloat(r.amount) || 0;
        const type = r.type || '支出';
        if (type === '支出' || type === '應付款項' || type === '轉出') {
            runningBal -= amt;
        } else {
            runningBal += amt;
        }
        balanceSnapshotMap[r.id] = runningBal;
    });

    // 2. 過濾出落在當前檢視週期內的交易
    const periodRecords = accAllRecords.filter(r => {
        if (!r.date) return false;
        const parts = r.date.replace(/-/g, '/').split('/');
        if (parts.length !== 3) return false;
        const dObj = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0);
        return dObj >= bounds.startDate && dObj <= bounds.endDate;
    });

    // 3. 統計當期各類型金額與筆數
    let outTotal = 0, outCount = 0;
    let inTotal = 0, inCount = 0;
    let adjustTotal = 0, adjustCount = 0;

    periodRecords.forEach(r => {
        const amt = parseFloat(r.amount) || 0;
        const type = r.type || '支出';
        if (type === '支出' || type === '應付款項' || type === '轉出') {
            outTotal += amt;
            outCount++;
        } else if (type === '餘額調整') {
            adjustTotal += amt;
            adjustCount++;
        } else {
            inTotal += amt;
            inCount++;
        }
    });

    const netTotal = inTotal + adjustTotal - outTotal;
    const maxStat = Math.max(outTotal, inTotal, Math.abs(adjustTotal), Math.abs(netTotal), 1);

    // 渲染收支統計長條區
    const statsBox = document.getElementById('acc-detail-stats-box');
    if (statsBox) {
        let rowsHTML = '';
        if (outCount > 0 || (inCount === 0 && adjustCount === 0)) {
            const w = Math.max(outTotal > 0 ? 4 : 0, Math.round((outTotal / maxStat) * 100));
            rowsHTML += `
                <div class="trends-stat-row">
                    <div class="trends-stat-left"><span>支出</span><span class="badge badge-red">${outCount}</span></div>
                    <div class="trends-stat-right">
                        <div class="trends-bar-track"><div class="trends-bar-fill fill-red" style="width: ${w}%;"></div></div>
                        <span class="text-red font-bold">-$${outTotal.toLocaleString()}</span>
                    </div>
                </div>`;
        }
        if (inCount > 0) {
            const w = Math.max(4, Math.round((inTotal / maxStat) * 100));
            rowsHTML += `
                <div class="trends-stat-row">
                    <div class="trends-stat-left"><span>收入</span><span class="badge badge-green">${inCount}</span></div>
                    <div class="trends-stat-right">
                        <div class="trends-bar-track"><div class="trends-bar-fill fill-green" style="width: ${w}%;"></div></div>
                        <span class="text-green font-bold">+$${inTotal.toLocaleString()}</span>
                    </div>
                </div>`;
        }
        if (adjustCount > 0) {
            const w = Math.max(4, Math.round((Math.abs(adjustTotal) / maxStat) * 100));
            rowsHTML += `
                <div class="trends-stat-row">
                    <div class="trends-stat-left"><span>餘額調整</span><span class="badge badge-blue">${adjustCount}</span></div>
                    <div class="trends-stat-right">
                        <div class="trends-bar-track"><div class="trends-bar-fill fill-blue" style="width: ${w}%;"></div></div>
                        <span class="text-blue font-bold">${adjustTotal >= 0 ? '+' : '-'}$${Math.abs(adjustTotal).toLocaleString()}</span>
                    </div>
                </div>`;
        }

        const netW = Math.max(periodRecords.length > 0 ? 4 : 0, Math.round((Math.abs(netTotal) / maxStat) * 100));
        const netPrefix = netTotal >= 0 ? '+' : '-';
        rowsHTML += `
            <div class="trends-stat-row" style="margin-top: 4px;">
                <div class="trends-stat-left"><span style="font-weight: 700;">總計</span><span class="badge badge-purple">${periodRecords.length}</span></div>
                <div class="trends-stat-right">
                    <div class="trends-bar-track"><div class="trends-bar-fill" style="width: ${netW}%; background: #a78bfa;"></div></div>
                    <span class="font-bold" style="color: #a78bfa;">${netPrefix}$${Math.abs(netTotal).toLocaleString()}</span>
                </div>
            </div>`;

        statsBox.innerHTML = rowsHTML;
    }

    // 4. 繪製每日帳戶餘額走勢面積圖 (SVG)
    renderAccountBalanceAreaChart(bounds, accAllRecords, periodRecords, acc);

    // 5. 渲染「一般記錄 (N)」與逐筆結餘列表
    const titleEl = document.getElementById('acc-detail-records-title');
    if (titleEl) titleEl.innerText = `一般記錄 (${periodRecords.length})`;

    const listContainer = document.getElementById('acc-detail-records-list');
    if (!listContainer) return;

    if (periodRecords.length === 0) {
        listContainer.innerHTML = `<p style="color: #8e8e93; text-align: center; margin-top: 30px; font-size: 14px;">本期尚無交易明細</p>`;
        return;
    }

    const displayRecords = [...periodRecords].sort((a, b) => {
        const diff = parseRecTime(a) - parseRecTime(b) || (a.id - b.id);
        return currentAccountDetailSortOrder === 'asc' ? diff : -diff;
    });

    const weekDays = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
    let listHTML = '';

    displayRecords.forEach(r => {
        const cleanCat = String(r.category || '').trim();
        const meta = (typeof categoryMetaMap !== 'undefined' && categoryMetaMap[cleanCat])
            ? categoryMetaMap[cleanCat]
            : { icon: 'tag', bgClass: 'i-shopping' };

        const isExpense = (r.type === '支出' || r.type === '應付款項' || r.type === '轉出');
        const amtColor = isExpense ? '#fb7185' : '#4ade80';
        const amtText = `${isExpense ? '' : '+'}$${parseFloat(r.amount).toLocaleString()}`;

        // 顯示名稱：若有設定商家優先顯示商家名（如全家），否則顯示分類名（如健身、午餐）
        const primaryTitle = (r.merchant && r.merchant.trim() !== '') ? r.merchant.trim() : cleanCat;
        const subNote = r.note ? r.note : (r.merchant ? cleanCat : '無備註');

        // 計算星期幾
        let weekDayStr = '';
        const parts = (r.date || '').replace(/-/g, '/').split('/');
        if (parts.length === 3) {
            const dObj = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
            if (!isNaN(dObj.getDay())) weekDayStr = ` ${weekDays[dObj.getDay()]}`;
        }
        const dateTimeHeader = `${r.date || ''}${weekDayStr} ${r.time || ''}`.trim();

        // 取得該筆交易當下的帳戶結餘快照
        const snapBal = balanceSnapshotMap[r.id] !== undefined ? balanceSnapshotMap[r.id] : 0;
        const snapText = `${snapBal < 0 ? '-' : ''}$${Math.abs(snapBal).toLocaleString()}`;

        listHTML += `
            <div onclick="openRecordSummary(${r.id})" style="margin-bottom: 18px; cursor: pointer;">
                <!-- 頂部：左側日期時間 / 右側當下帳戶結餘 -->
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; font-size: 12px;">
                    <span style="color: #d1d1d6; font-weight: 600;">${dateTimeHeader}</span>
                    <span style="color: #8e8e93; font-weight: 600;">${snapText}</span>
                </div>

                <!-- 主列：左側圖示+商家或分類+備註 / 右側金額+專案帳戶膠囊 -->
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px;">
                    <div style="display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0;">
                        <div class="cate-icon-wrapper ${meta.bgClass}" style="width: 44px; height: 44px; margin: 0; border-radius: 50%; flex-shrink: 0;">
                            <i data-lucide="${meta.icon}" style="width: 20px; height: 20px;"></i>
                        </div>
                        <div style="min-width: 0;">
                            <div style="font-size: 16px; font-weight: 700; color: #ffffff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${primaryTitle}</div>
                            <div style="font-size: 12px; color: #8e8e93; margin-top: 3px; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${subNote}</div>
                        </div>
                    </div>

                    <div style="text-align: right; flex-shrink: 0;">
                        <div style="font-size: 17px; font-weight: 700; color: ${amtColor}; margin-bottom: 5px;">${amtText}</div>
                        <div style="display: flex; gap: 5px; justify-content: flex-end;">
                            <span style="border: 1px solid rgba(255,255,255,0.18); color: #a1a1aa; font-size: 10px; padding: 1px 7px; border-radius: 10px;">${r.project || '生活開銷'}</span>
                            <span style="border: 1px solid rgba(255,255,255,0.18); color: #a1a1aa; font-size: 10px; padding: 1px 7px; border-radius: 10px;">${acc.name}</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    });

    listContainer.innerHTML = listHTML;
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

/**
 * 繪製帳戶每日餘額走勢面積圖 (SVG)
 */
function renderAccountBalanceAreaChart(bounds, accAllRecords, periodRecords, acc) {
    const svg = document.getElementById('acc-detail-balance-svg');
    if (!svg) return;

    // 計算區間開始前的期初餘額
    let startBal = parseFloat(acc.initialAmount) || 0;
    if (acc.isCredit && startBal > 0) startBal = -startBal;

    accAllRecords.forEach(r => {
        if (!r.date) return;
        const parts = r.date.replace(/-/g, '/').split('/');
        if (parts.length !== 3) return;
        const dObj = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0);
        if (dObj < bounds.startDate) {
            const amt = parseFloat(r.amount) || 0;
            const isOut = (r.type === '支出' || r.type === '應付款項' || r.type === '轉出');
            startBal += isOut ? -amt : amt;
        }
    });

    // 建立區間內每一天的餘額序列
    const dailyPoints = [];
    const cursor = new Date(bounds.startDate);
    let running = startBal;

    while (cursor <= bounds.endDate) {
        const y = cursor.getFullYear();
        const m = cursor.getMonth() + 1;
        const d = cursor.getDate();

        periodRecords.forEach(r => {
            const parts = (r.date || '').replace(/-/g, '/').split('/');
            if (parts.length === 3 && parseInt(parts[0], 10) === y && parseInt(parts[1], 10) === m && parseInt(parts[2], 10) === d) {
                const amt = parseFloat(r.amount) || 0;
                const isOut = (r.type === '支出' || r.type === '應付款項' || r.type === '轉出');
                running += isOut ? -amt : amt;
            }
        });

        dailyPoints.push({ label: `${m}/${d}`, val: running });
        cursor.setDate(cursor.getDate() + 1);
    }

    if (dailyPoints.length === 0) return;

    const vals = dailyPoints.map(p => p.val);
    let maxVal = Math.max(...vals);
    let minVal = Math.min(...vals);
    if (maxVal === minVal) {
        maxVal += 1000;
        minVal -= 1000;
    }
    const span = maxVal - minVal;

    const chartLeft = 42;
    const chartRight = 332;
    const chartTop = 14;
    const chartBottom = 96;
    const chartW = chartRight - chartLeft;
    const chartH = chartBottom - chartTop;

    const formatK = (v) => {
        if (Math.abs(v) >= 1000) return `${Math.round(v / 1000)}K`;
        return `${Math.round(v)}`;
    };

    const midVal = (maxVal + minVal) / 2;
    const yLabels = [
        { y: chartTop + 4, text: formatK(maxVal) },
        { y: chartTop + chartH / 2 + 4, text: formatK(midVal) },
        { y: chartBottom, text: formatK(minVal) }
    ];

    const coords = dailyPoints.map((pt, idx) => {
        const x = chartLeft + (dailyPoints.length > 1 ? (idx / (dailyPoints.length - 1)) * chartW : 0);
        const ratio = (pt.val - minVal) / span;
        const y = chartBottom - ratio * chartH;
        return { x: x.toFixed(1), y: y.toFixed(1), label: pt.label };
    });

    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
    const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${chartBottom} L ${coords[0].x} ${chartBottom} Z`;

    const stepIdx = Math.max(1, Math.floor((coords.length - 1) / 3));
    const xTickIndices = [0, stepIdx, stepIdx * 2, coords.length - 1];

    svg.innerHTML = `
        <defs>
            <linearGradient id="accBalGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#a78bfa" stop-opacity="0.45"/>
                <stop offset="100%" stop-color="#a78bfa" stop-opacity="0.02"/>
            </linearGradient>
        </defs>
        ${yLabels.map(yl => `
            <line x1="${chartLeft}" y1="${yl.y - 4}" x2="${chartRight}" y2="${yl.y - 4}" stroke="rgba(255,255,255,0.05)" stroke-width="1"/>
            <text x="34" y="${yl.y}" fill="#8e8e93" font-size="11" text-anchor="end">${yl.text}</text>
        `).join('')}
        <path d="${areaPath}" fill="url(#accBalGrad)"/>
        <path d="${linePath}" fill="none" stroke="#a78bfa" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
        ${xTickIndices.map(idx => {
            const c = coords[idx];
            return c ? `<text x="${c.x}" y="116" fill="#8e8e93" font-size="11" text-anchor="middle">${c.label}</text>` : '';
        }).join('')}
    `;
}

function switchDetailTab(tabIndex) {
    const tabs = document.querySelectorAll('#page-account-detail .detail-tab');
    const transContent = document.getElementById('tab-content-transactions');
    const infoContent = document.getElementById('tab-content-info');

    tabs.forEach((tab, i) => {
        tab.classList.toggle('active', i === tabIndex);
    });

    if (tabIndex === 0) {
        if (transContent) transContent.style.display = 'block';
        if (infoContent) infoContent.style.display = 'none';
    } else {
        if (transContent) transContent.style.display = 'none';
        if (infoContent) infoContent.style.display = 'block';
    }
}

function saveAccount() {
    const name = document.getElementById('acc-name').value;
    const amountInput = document.getElementById('acc-amount').value;
    const groupElement = document.getElementById('selected-group-text');
    const group = groupElement ? groupElement.innerText.replace('chevron-right', '').trim() : '未分組';
    const isCredit = document.getElementById('in-is-credit').checked;
    const cycleSlider = document.getElementById('cycle-slider');
    const cycleDay = cycleSlider ? parseInt(cycleSlider.value, 10) : 31;

    // 信用帳戶專屬欄位
    const creditLimit = isCredit ? (parseFloat(document.getElementById('in-credit-limit')?.value) || 0) : 0;
    const isShareLimit = isCredit ? !!document.getElementById('in-share-limit')?.checked : false;
    const shareLimitWith = (isCredit && isShareLimit) ? selectedShareLimitTarget : '';
    const dueDateMode = isCredit && selectedDueDateText !== '尚未設定' ? currentDueMode : null;
    const dueDateDay = isCredit && selectedDueDateText !== '尚未設定' ? selectedDueDay : null;
    const dueDateText = isCredit ? selectedDueDateText : '';

    if (!name) { alert('請輸入帳戶名稱'); return; }
    if (isCredit && isShareLimit && !shareLimitWith) {
        alert('已開啟額度共用，請選擇要共用的信用帳戶！');
        return;
    }

    const initVal = parseFloat(amountInput) || 0;
    const savedAccounts = JSON.parse(localStorage.getItem('koin_accounts')) || [];
    const newAccount = { 
        name, 
        amount: initVal,
        initialAmount: initVal,
        group: group, 
        isCredit,
        cycleDay: cycleDay,
        dueDateMode,
        dueDateDay,
        dueDateText,
        creditLimit,
        isShareLimit,
        shareLimitWith,
        id: Date.now() 
    };

    savedAccounts.push(newAccount);
    localStorage.setItem('koin_accounts', JSON.stringify(savedAccounts));

    // 重置表單狀態
    document.getElementById('acc-name').value = '';
    document.getElementById('acc-amount').value = '0';
    if (document.getElementById('in-credit-limit')) {
        document.getElementById('in-credit-limit').value = '';
        document.getElementById('in-credit-limit').disabled = false;
    }
    if (document.getElementById('in-share-limit')) document.getElementById('in-share-limit').checked = false;
    if (document.getElementById('share-limit-target-row')) document.getElementById('share-limit-target-row').style.display = 'none';
    if (document.getElementById('due-date-display')) document.getElementById('due-date-display').innerHTML = `尚未設定 <i data-lucide="chevron-right" class="s-icon"></i>`;
    if (document.getElementById('share-limit-target-display')) document.getElementById('share-limit-target-display').innerHTML = `選擇信用帳戶 <i data-lucide="chevron-right" class="s-icon"></i>`;
    selectedDueDateText = '尚未設定';
    selectedShareLimitTarget = '';

    renderAccountOverview();
    showPage('page-overview');
}

function selectGroup(name) {
    const display = document.getElementById('selected-group-text');
    if (display) {
        display.innerHTML = `${name} <i data-lucide="chevron-right" class="s-icon"></i>`;
    }
    closeModal('group-picker-modal');
}

function setRecordType(type, el) {
    if (typeof recordState !== 'undefined') recordState.type = type;
    
    document.querySelectorAll('#record-type-tabs span').forEach(s => s.classList.remove('active', 'text-blue'));
    if (el) el.classList.add('active', 'text-blue');

    const expenseGrid = document.getElementById('grid-expense');
    const incomeGrid = document.getElementById('grid-income');
    const transferGrid = document.getElementById('grid-transfer');
    const receivableGrid = document.getElementById('grid-receivable');
    const payableGrid = document.getElementById('grid-payable');
    
    if (expenseGrid) expenseGrid.classList.remove('active');
    if (incomeGrid) incomeGrid.classList.remove('active');
    if (transferGrid) transferGrid.classList.remove('active');
    if (receivableGrid) receivableGrid.classList.remove('active');
    if (payableGrid) payableGrid.classList.remove('active');

    if (type === '支出' && expenseGrid) expenseGrid.classList.add('active');
    else if (type === '收入' && incomeGrid) incomeGrid.classList.add('active');
    else if (type === '轉帳' && transferGrid) transferGrid.classList.add('active');
    else if (type === '應收款項' && receivableGrid) receivableGrid.classList.add('active');
    else if (type === '應付款項' && payableGrid) payableGrid.classList.add('active');

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function handleFabClick(element) {
    const activePage = document.querySelector('.page.active');
    if (!activePage) return;
    
    const currentPage = activePage.id;
    
    if (currentPage !== 'page-calendar') {
        showPage('page-calendar', element);
        if (typeof focusOnCurrentMonth === 'function') {
            setTimeout(() => {
                focusOnCurrentMonth();
                updateCalendarHeaderToToday();
            }, 50); 
        }
    } else {
        resetRecordFormButtons();
        showPage('page-add-record', element);
    }
}

/**
 * 更新日曆 Header 標題為「當天完整日期 (YYYY/MM/DD)」
 */
function updateCalendarHeaderToToday() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    
    const headerTitle = document.getElementById('full-calendar-month');
    if (headerTitle) {
        headerTitle.innerText = `${year}/${month}/${day}`;
    }
}

// ==========================================
// 模組彈窗共用控制
// ==========================================
function openModal(id) {
    const modal = document.getElementById(id);
    if (modal) {
        modal.style.setProperty('display', 'flex', 'important');
        modal.classList.add('active');
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }
}

function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) {
        modal.style.setProperty('display', 'none', 'important');
        modal.classList.remove('active');
    }
}

function handleMenuAction(action) {
    closeModal('more-options-modal');
    if (action === '調整餘額') {
        openAdjustBalancePage();
    } else if (action === '對帳模式') {
        alert('對帳模式已啟動：請勾選已核對之交易項目。');
    } else if (action === '匯出 CSV') {
        exportRecordsToCSV();
    } else if (action === '重新計算餘額') {
        recalculateAllBalances();
    }
}

function deleteAccountAction() {
    if (confirm("確定要刪除此帳戶嗎？所有交易紀錄將被移除。")) {
        let accounts = JSON.parse(localStorage.getItem('koin_accounts')) || [];
        if (typeof currentActiveAccountIndex !== 'undefined' && currentActiveAccountIndex !== null) {
            accounts.splice(currentActiveAccountIndex, 1);
            localStorage.setItem('koin_accounts', JSON.stringify(accounts));
            closeModal('more-options-modal');
            renderAccountOverview(); 
            showPage('page-overview');
        }
    }
}

function openCyclePicker() {
    const slider = document.getElementById('cycle-slider');
    const currentVal = slider ? slider.value : '31';
    updateCycleText(currentVal);
    openModal('cycle-picker-modal');
}

/**
 * 依據系統當前日期與結帳日設定，動態計算帳戶當月帳單週期起訖區間
 * @param {Number|String} cycleVal 結帳日 (1~30 為每月幾號，31 為每月月底)
 * @returns {String} 例如 '2026/12/01 – 2026/12/31'
 */
function getAccountCycleRange(cycleVal = 31) {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1; // 1 ~ 12
    const curDay = now.getDate();
    const pad = (n) => String(n).padStart(2, '0');

    const val = parseInt(cycleVal, 10) || 31;

    // 1. 每月月底：直接取系統當月 1 號至當月最後一天
    if (val === 31) {
        const lastDayOfCurMonth = new Date(curYear, curMonth, 0).getDate();
        return `${curYear}/${pad(curMonth)}/01 – ${curYear}/${pad(curMonth)}/${pad(lastDayOfCurMonth)}`;
    }

    // 2. 指定結帳日 (例如每月 15 號)：依據今天日期決定落在哪一期區間
    let startDate, endDate;
    if (curDay <= val) {
        // 尚未超過本月結帳日 -> 上月結帳日 ~ 本月結帳日
        const prevMonthDate = new Date(curYear, curMonth - 2, 1);
        const pYear = prevMonthDate.getFullYear();
        const pMonth = prevMonthDate.getMonth() + 1;
        const maxPrevDay = new Date(pYear, pMonth, 0).getDate();
        const maxCurDay = new Date(curYear, curMonth, 0).getDate();

        startDate = `${pYear}/${pad(pMonth)}/${pad(Math.min(val, maxPrevDay))}`;
        endDate = `${curYear}/${pad(curMonth)}/${pad(Math.min(val, maxCurDay))}`;
    } else {
        // 已超過本月結帳日 -> 本月結帳日 ~ 下月結帳日
        const nextMonthDate = new Date(curYear, curMonth, 1);
        const nYear = nextMonthDate.getFullYear();
        const nMonth = nextMonthDate.getMonth() + 1;
        const maxCurDay = new Date(curYear, curMonth, 0).getDate();
        const maxNextDay = new Date(nYear, nMonth, 0).getDate();

        startDate = `${curYear}/${pad(curMonth)}/${pad(Math.min(val, maxCurDay))}`;
        endDate = `${nYear}/${pad(nMonth)}/${pad(Math.min(val, maxNextDay))}`;
    }

    return `${startDate} – ${endDate}`;
}

function updateCycleText(val) {
    const rangeDisplay = document.getElementById('modal-date-range');
    const noteDisplay = document.getElementById('modal-cycle-note');
    if (!rangeDisplay || !noteDisplay) return;

    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;

    const pad = (n) => String(n).padStart(2, '0');

    if (val == 31) {
        const lastDayOfCurMonth = new Date(curYear, curMonth, 0).getDate();
        rangeDisplay.innerText = `${curYear}/${pad(curMonth)}/01 – ${curYear}/${pad(curMonth)}/${pad(lastDayOfCurMonth)}`;
        noteDisplay.innerText = "帳單結帳日：每月月底";
    } else {
        const dayNum = parseInt(val, 10);
        const prevDate = new Date(curYear, curMonth - 2, 1);
        const prevYear = prevDate.getFullYear();
        const prevMonth = prevDate.getMonth() + 1;

        const maxPrevDay = new Date(prevYear, prevMonth, 0).getDate();
        const actualPrevDay = Math.min(dayNum, maxPrevDay);

        const maxCurDay = new Date(curYear, curMonth, 0).getDate();
        const actualCurDay = Math.min(dayNum, maxCurDay);

        rangeDisplay.innerText = `${prevYear}/${pad(prevMonth)}/${pad(actualPrevDay)} – ${curYear}/${pad(curMonth)}/${pad(actualCurDay)}`;
        noteDisplay.innerText = `帳單結帳日：每月 ${dayNum} 號`;
    }
}

function confirmCycle() {
    const slider = document.getElementById('cycle-slider');
    const val = slider ? slider.value : '31';
    const text = (val == 31) ? "每月月底" : `每月 ${val} 號`;
    
    const displayEl = document.getElementById('main-cycle-display');
    if (displayEl) {
        displayEl.innerHTML = `${text} <i data-lucide="chevron-right" class="s-icon"></i>`;
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }
    
    closeModal('cycle-picker-modal');
}

function openGroupPicker() { openModal('group-picker-modal'); }

function toggleCreditFields() {
    const isCredit = document.getElementById('in-is-credit').checked;
    document.getElementById('credit-extra-fields').style.display = isCredit ? 'block' : 'none';
    const displayAmount = document.getElementById('add-display-amount');
    if (displayAmount) displayAmount.className = isCredit ? 'val text-red' : 'val text-green';
}

let currentDueMode = 'fixed';
let selectedDueDay = 1;

function openDueDateModal() { backToDueMode(); openModal('due-date-modal'); }
function backToDueMode() {
    document.getElementById('due-mode-selection').style.display = 'block';
    document.getElementById('due-mode-footer').style.display = 'flex';
    document.getElementById('due-detail-picker').style.display = 'none';
}

const WHEEL_ITEM_HEIGHT = 44;

function enterDueDetail(mode) {
    currentDueMode = mode;
    document.getElementById('due-mode-selection').style.display = 'none';
    document.getElementById('due-mode-footer').style.display = 'none';
    document.getElementById('due-detail-picker').style.display = 'block';

    const subtitleEl = document.getElementById('due-detail-subtitle');
    if (subtitleEl) {
        subtitleEl.innerText = (mode === 'fixed') ? '每月固定第幾日' : '結帳日後第幾日';
    }

    const list = document.getElementById('picker-scroll-list');
    if (!list) return;
    list.innerHTML = '';

    // 1. 頂部空白墊片 (讓第 1 天可以捲到正中央)
    const topSpacer = document.createElement('div');
    topSpacer.className = 'wheel-picker-spacer';
    list.appendChild(topSpacer);

    // 2. 產生 1 ~ 31 日選項
    const prefix = (mode === 'fixed') ? '每月第 ' : '結帳後 ';
    for (let i = 1; i <= 31; i++) {
        const item = document.createElement('div');
        item.className = `wheel-picker-item ${i === selectedDueDay ? 'selected' : ''}`;
        item.innerText = `${prefix}${i} 日`;
        item.dataset.day = i;
        item.onclick = function () {
            list.scrollTo({
                top: (i - 1) * WHEEL_ITEM_HEIGHT,
                behavior: 'smooth'
            });
        };
        list.appendChild(item);
    }

    // 3. 底部空白墊片 (讓第 31 天可以捲到正中央)
    const bottomSpacer = document.createElement('div');
    bottomSpacer.className = 'wheel-picker-spacer';
    list.appendChild(bottomSpacer);

    // 4. 監聽捲動，即時計算目前停在中央的是第幾天並高亮
    let scrollTimer = null;
    list.onscroll = function () {
        const index = Math.round(list.scrollTop / WHEEL_ITEM_HEIGHT);
        const clampedDay = Math.max(1, Math.min(31, index + 1));

        if (clampedDay !== selectedDueDay) {
            selectedDueDay = clampedDay;
            list.querySelectorAll('.wheel-picker-item').forEach(el => {
                el.classList.toggle('selected', parseInt(el.dataset.day, 10) === selectedDueDay);
            });
        }

        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => {
            selectedDueDay = Math.max(1, Math.min(31, Math.round(list.scrollTop / WHEEL_ITEM_HEIGHT) + 1));
        }, 120);
    };

    // 5. 開啟時自動定位到先前選取的天數
    requestAnimationFrame(() => {
        list.scrollTop = (selectedDueDay - 1) * WHEEL_ITEM_HEIGHT;
    });
}

function confirmDueDate() {
    const labelText = (currentDueMode === 'fixed')
        ? `每月固定第 ${selectedDueDay} 日`
        : `結帳日後第 ${selectedDueDay} 日`;

    selectedDueDateText = labelText;

    const dueDisplay = document.getElementById('due-date-display');
    if (dueDisplay) {
        dueDisplay.innerHTML = `${labelText} <i data-lucide="chevron-right" class="s-icon"></i>`;
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }
    closeModal('due-date-modal');
}

// 信用帳戶額度共用與繳款期限狀態
let selectedDueDateText = '尚未設定';
let selectedShareLimitTarget = '';

/**
 * 切換「額度共用」開關：顯示/隱藏共用對象選擇列，並控制信用額度欄位狀態
 */
function toggleShareLimitFields() {
    const isShare = document.getElementById('in-share-limit')?.checked;
    const targetRow = document.getElementById('share-limit-target-row');
    const limitInput = document.getElementById('in-credit-limit');

    if (targetRow) targetRow.style.display = isShare ? 'flex' : 'none';
    if (limitInput) {
        limitInput.disabled = !!isShare;
        limitInput.placeholder = isShare ? '依共用對象額度' : '例如 80000';
        if (isShare && !selectedShareLimitTarget) {
            limitInput.value = '';
        }
    }
}

/**
 * 開啟「選擇額度共用帳戶」彈窗 (僅列出目前已存在的信用帳戶)
 */
function openShareLimitModal() {
    const container = document.getElementById('share-limit-options');
    if (!container) return;

    const savedAccounts = JSON.parse(localStorage.getItem('koin_accounts')) || [];
    const creditAccounts = savedAccounts.filter(acc => acc.isCredit);

    if (creditAccounts.length === 0) {
        container.innerHTML = `<div class="option-item" style="color: #8e8e93; text-align: center; padding: 16px;">目前尚無其他信用帳戶可共用額度</div>`;
    } else {
        container.innerHTML = creditAccounts.map(acc => {
            const safeName = acc.name.replace(/'/g, "\\'");
            const limitText = (parseFloat(acc.creditLimit) || 0).toLocaleString();
            return `
                <div class="option-item" onclick="selectShareLimitAccount('${safeName}', ${parseFloat(acc.creditLimit) || 0})" style="display: flex; justify-content: space-between; align-items: center;">
                    <span>${acc.name}</span>
                    <small style="color: #8e8e93;">額度 $${limitText}</small>
                </div>
            `;
        }).join('');
    }

    openModal('share-limit-modal');
}

/**
 * 選定共用對象後，自動帶入該卡額度
 */
function selectShareLimitAccount(name, limitVal) {
    selectedShareLimitTarget = name;
    const displayEl = document.getElementById('share-limit-target-display');
    const limitInput = document.getElementById('in-credit-limit');

    if (displayEl) {
        displayEl.innerHTML = `${name} <i data-lucide="chevron-right" class="s-icon"></i>`;
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }
    if (limitInput) {
        limitInput.value = limitVal || '';
    }
    closeModal('share-limit-modal');
}

/**
 * 更多功能操作處理器
 */
function handleSettingsAction(action) {
    if (action === 'Google 帳號登入') {
        alert('正在啟動 Google OAuth 安全登入驗證...');
    } else if (action === '匯出 CSV') {
        exportRecordsToCSV();
    } else if (action === '從 CSV 匯入') {
        triggerCSVImport();
    } else if (action === '備份 ZIP') {
        backupAllDataToZIP();
    } else if (action === '還原 ZIP') {
        triggerZIPRestore();
    } else if (action === '清除所有快取') {
        if (confirm('警告：這將會永久刪除本機所有的帳戶與記帳紀錄，確定要重置嗎？')) {
            localStorage.clear();
            alert('資料已完全重置。系統將重新載入。');
            window.location.reload();
        }
    }
}

/**
 * 真實匯出 CSV 檔案引擎 (加入 UTF-8 BOM 避免 Excel 中文亂碼)
 */
function exportRecordsToCSV() {
    const records = JSON.parse(localStorage.getItem('koin_records') || '[]');
    
    if (records.length === 0) {
        alert('目前尚無任何記帳紀錄可匯出！');
        return;
    }

    // CSV 表頭定義 (包含商家與標籤欄位，確保完整備份與還原)
    const headers = ['記錄ID', '日期', '時間', '收支類型', '主分類', '子項目', '金額', '帳戶', '歸屬專案', '商家', '標籤', '備註'];

    const rows = records.map(r => {
        const rawCat = (r.category || '未分類').trim();
        let parentCat = rawCat;
        if (typeof categoryMetaMap !== 'undefined' && categoryMetaMap[rawCat]) {
            parentCat = categoryMetaMap[rawCat].parent || rawCat;
        }

        const safeStr = (str) => `"${String(str || '').replace(/"/g, '""')}"`;
        const tagsStr = Array.isArray(r.tags) ? r.tags.join('|') : '';

        return [
            r.id,
            safeStr(r.date),
            safeStr(r.time || '12:00'),
            safeStr(r.type || '支出'),
            safeStr(parentCat),
            safeStr(rawCat),
            parseFloat(r.amount) || 0,
            safeStr(r.account || '錢包'),
            safeStr(r.project || '生活開銷'),
            safeStr(r.merchant || ''),
            safeStr(tagsStr),
            safeStr(r.note || '')
        ].join(',');
    });

    // 加上 UTF-8 BOM (\uFEFF) 讓 Excel 正確辨識繁體中文
    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    
    const url = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement('a');
    const today = new Date();
    const dateStamp = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
    
    downloadAnchor.href = url;
    downloadAnchor.setAttribute('download', `Koin_記帳歷史資料_${dateStamp}.csv`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    document.body.removeChild(downloadAnchor);
    URL.revokeObjectURL(url);
}

/**
 * 觸發隱藏的檔案選擇器
 */
function triggerCSVImport() {
    const fileInput = document.getElementById('csv-import-input');
    if (fileInput) {
        fileInput.value = ''; // 重置選取狀態，確保重複選同一檔案也能觸發 onchange
        fileInput.click();
    }
}

/**
 * 解析單行 CSV 字串 (支援雙引號包覆與內部逗號、轉義引號)
 */
function parseCSVLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        const nextChar = line[i + 1];

        if (char === '"') {
            if (inQuotes && nextChar === '"') {
                current += '"';
                i++; // 跳過轉義引號
            } else {
                inQuotes = !inQuotes;
            }
        } else if (char === ',' && !inQuotes) {
            result.push(current.trim());
            current = '';
        } else {
            current += char;
        }
    }
    result.push(current.trim());
    return result;
}

/**
 * 讀取並匯入 CSV 檔案至本機資料庫 (支援防重複比對與帳戶餘額自動連動)
 */
function handleCSVFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            // 移除可能存在的 UTF-8 BOM (\uFEFF) 並依換行切割
            const text = e.target.result.replace(/^\uFEFF/, '');
            const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');

            if (lines.length <= 1) {
                alert('CSV 檔案內沒有可匯入的資料列！');
                return;
            }

            const existingRecords = JSON.parse(localStorage.getItem('koin_records') || '[]');
            const existingIds = new Set(existingRecords.map(r => String(r.id)));
            let accounts = JSON.parse(localStorage.getItem('koin_accounts') || '[]');

            // 檢查表頭欄位數，兼容舊版 10 欄與新版 12 欄格式
            const headerCols = parseCSVLine(lines[0]);
            const hasMerchantAndTags = headerCols.includes('商家');

            let importedCount = 0;
            let skippedCount = 0;

            for (let i = 1; i < lines.length; i++) {
                const cols = parseCSVLine(lines[i]);
                if (cols.length < 7) continue;

                const rawId = cols[0] ? String(cols[0]) : String(Date.now() + i);
                
                // 若已存在相同記錄 ID，自動跳過避免重複記帳
                if (existingIds.has(rawId)) {
                    skippedCount++;
                    continue;
                }

                const date = (cols[1] || _todayStr).replace(/-/g, '/');
                const time = cols[2] || '12:00';
                const type = cols[3] || '支出';
                const category = cols[5] || cols[4] || '未分類';
                const amount = parseFloat(cols[6]) || 0;
                const accountName = cols[7] || '錢包';
                const project = cols[8] || '生活開銷';

                let merchant = '';
                let tags = [];
                let note = '';

                if (hasMerchantAndTags && cols.length >= 12) {
                    merchant = cols[9] || '';
                    tags = cols[10] ? cols[10].split('|').filter(Boolean) : [];
                    note = cols[11] || '';
                } else {
                    note = cols[9] || '';
                }

                if (amount <= 0) continue;

                const newRecord = {
                    id: Number(rawId) || (Date.now() + i),
                    type,
                    category,
                    amount,
                    account: accountName,
                    project,
                    date,
                    time,
                    note,
                    merchant,
                    tags,
                    advType: 'single'
                };

                existingRecords.push(newRecord);
                existingIds.add(String(newRecord.id));
                importedCount++;

                // 同步加減對應帳戶餘額 (若帳戶不存在則自動建立)
                let targetAcc = accounts.find(a => a.name === accountName);
                if (!targetAcc) {
                    targetAcc = { name: accountName, amount: 0, group: '現金', isCredit: false, id: Date.now() + i };
                    accounts.push(targetAcc);
                }

                if (type === '支出' || type === '應付款項') {
                    targetAcc.amount = (parseFloat(targetAcc.amount) || 0) - amount;
                } else if (type === '收入' || type === '應收款項') {
                    targetAcc.amount = (parseFloat(targetAcc.amount) || 0) + amount;
                }
            }

            localStorage.setItem('koin_records', JSON.stringify(existingRecords));
            localStorage.setItem('koin_accounts', JSON.stringify(accounts));

            // 刷新全域所有畫面數據
            renderAccountOverview();
            renderDailyDetailsList();
            if (typeof renderProjectsPage === 'function') renderProjectsPage();
            if (typeof refreshCurrentTrendsView === 'function') refreshCurrentTrendsView();

            alert(`CSV 匯入完成！\n成功匯入：${importedCount} 筆\n略過重複：${skippedCount} 筆`);
        } catch (err) {
            console.error('CSV 解析錯誤:', err);
            alert('匯入失敗：CSV 檔案格式不正確或編碼無法辨識。');
        }
    };

    reader.readAsText(file, 'UTF-8');
}

function handleSettingsToggleHide(isChecked) {
    if (typeof isAmountHidden !== 'undefined') {
        isAmountHidden = isChecked;
        const eyeIcon = document.getElementById('eye-toggle');
        if (eyeIcon) {
            eyeIcon.setAttribute('data-lucide', isAmountHidden ? 'eye-off' : 'eye');
        }
        updateAmountDisplay();
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }
}

/**
 * 根據當前選取的日期，動態渲染日曆頁面下方的交易明細
 */
function renderDailyDetailsList() {
    const detailContainer = document.getElementById('daily-details-list');
    if (!detailContainer) return;

    const localRecords = JSON.parse(localStorage.getItem('koin_records')) || [];
    
    let currentSelectedDate = recordState.date;
    if (!currentSelectedDate) {
        currentSelectedDate = _todayStr;
        recordState.date = currentSelectedDate;
    }

    const normalizeDate = (dStr) => {
        if (!dStr) return '';
        const parts = dStr.replace(/-/g, '/').split('/');
        if (parts.length === 3) {
            return `${parts[0]}/${String(parts[1]).padStart(2, '0')}/${String(parts[2]).padStart(2, '0')}`;
        }
        return dStr;
    };

    const targetDateNormalized = normalizeDate(currentSelectedDate);
    const todayRecords = localRecords.filter(rec => normalizeDate(rec.date) === targetDateNormalized);

    if (todayRecords.length === 0) {
        detailContainer.innerHTML = `<p style="color: #8e8e93; text-align: center; margin-top: 30px; font-size: 14px;">當天尚無交易明細</p>`;
        return;
    }

    detailContainer.innerHTML = ''; 

    todayRecords.forEach(rec => {
        const cleanCategory = String(rec.category || '').trim();
        const meta = categoryMetaMap[cleanCategory] || { parent: '其他', icon: 'tag', bgClass: 'i-income-gold' };
        const isExpense = (rec.type === '支出' || rec.type === '應付款項');
        const amountColorClass = isExpense ? 'text-red' : 'text-green';
        const formattedAmount = `${isExpense ? '-' : '+'}$${parseFloat(rec.amount).toLocaleString()}`;

        const itemHTML = `
            <div class="form-group" style="padding: 0; margin-bottom: 12px; cursor: pointer;" onclick="openRecordSummary(${rec.id})">
                <div class="form-row" style="background: #1c1c28; padding: 14px 16px; border-radius: 16px; border-bottom: none;">
                    <div style="display: flex; align-items: center; gap: 14px;">
                        <div class="cate-icon-wrapper ${meta.bgClass}" style="width: 44px; height: 44px; margin-bottom: 0;">
                            <i data-lucide="${meta.icon}"></i>
                        </div>
                        <div style="display: flex; flex-direction: column; gap: 4px;">
                            <span style="font-size: 15px; font-weight: 600; color: #ffffff; text-align: left;">${rec.category}</span>
                            <div style="display: flex; gap: 6px;">
                                <span style="background: rgba(255,255,255,0.05); color: #8e8e93; font-size: 10px; padding: 2px 8px; border-radius: 6px;">${rec.project || '生活開銷'}</span>
                                <span style="background: rgba(93,93,255,0.1); color: #8e8e93; font-size: 10px; padding: 2px 8px; border-radius: 6px;">${rec.account || '錢包'}</span>
                            </div>
                        </div>
                    </div>
                    <span class="${amountColorClass}" style="font-size: 17px; font-weight: 700;">
                        ${formattedAmount}
                    </span>
                </div>
            </div>
        `;
        detailContainer.insertAdjacentHTML('beforeend', itemHTML);
    });

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

/**
 * 點擊明細項目，開啟【記帳明細摘要彈窗】並精準連動
 */
function openRecordSummary(recordId) {
    currentViewingRecordId = recordId;
    const records = JSON.parse(localStorage.getItem('koin_records') || '[]');
    const rec = records.find(r => r.id === recordId);
    if (!rec) return;

    const meta = categoryMetaMap[rec.category] || { parent: '購物', icon: 'tag', bgClass: 'i-shopping' };
    const isExpense = (rec.type === '支出' || rec.type === '應付款項');

    const mainCatBg = document.getElementById('summary-main-cat-bg');
    const mainCatName = document.getElementById('summary-main-cat-name');
    const mainCatIcon = document.getElementById('summary-main-cat-icon');

    if (mainCatBg) mainCatBg.className = `summary-hero-circle ${meta.bgClass}`;
    if (mainCatName) mainCatName.innerText = meta.parent;
    if (mainCatIcon) mainCatIcon.setAttribute('data-lucide', meta.icon);

    const noteEl = document.getElementById('summary-note-text');
    const subCatIcon = document.getElementById('summary-sub-cat-icon');
    const subCatName = document.getElementById('summary-sub-cat-name');
    const amountEl = document.getElementById('summary-amount-text');
    const accountEl = document.getElementById('summary-account-text');
    const projectEl = document.getElementById('summary-project-text');
    const merchantEl = document.getElementById('summary-merchant-text');
    const advEl = document.getElementById('summary-adv-text');
    const dateEl = document.getElementById('summary-date-text');
    const timeEl = document.getElementById('summary-time-text');
    const tagsRow = document.getElementById('summary-tags-row');

    if (noteEl) noteEl.innerText = rec.note || '無備註事項';
    if (subCatName) subCatName.innerText = rec.category;
    if (subCatIcon) subCatIcon.setAttribute('data-lucide', meta.icon);
    
    if (amountEl) {
        amountEl.innerText = `${isExpense ? '-' : '+'}$${parseFloat(rec.amount).toLocaleString()}`;
        amountEl.style.color = isExpense ? '#fb7185' : '#4ade80';
    }

    if (accountEl) accountEl.innerText = rec.account || '錢包';
    if (projectEl) projectEl.innerText = rec.project || '生活開銷';

    // 連動商家顯示
    if (merchantEl) {
        merchantEl.innerText = rec.merchant || '未設定商家';
        merchantEl.style.color = rec.merchant ? '#ffffff' : '#8e8e93';
    }

    // 連動進階設定顯示 (單次 / 週期 / 分期)
    if (advEl) {
        const advMap = { single: '單次', cycle: '週期', install: '分期' };
        advEl.innerText = advMap[rec.advType || 'single'] || '單次';
    }

    if (dateEl) dateEl.innerText = rec.date || _todayStr;
    if (timeEl) timeEl.innerText = rec.time || '12:00';

    // 連動標籤顯示
    if (tagsRow) {
        if (Array.isArray(rec.tags) && rec.tags.length > 0) {
            tagsRow.style.display = 'flex';
            tagsRow.innerHTML = rec.tags.map(t => `
                <span style="background: rgba(93,93,255,0.18); color: #a78bfa; font-size: 11px; font-weight: 600; padding: 3px 9px; border-radius: 12px;"># ${t}</span>
            `).join('');
        } else {
            tagsRow.style.display = 'none';
            tagsRow.innerHTML = '';
        }
    }

    openModal('record-summary-modal');
}

/**
 * 點擊摘要彈窗右上角【編輯筆圖示】，切換至編輯記錄頁並反填所有欄位
 */
function openEditRecordPage() {
    closeModal('record-summary-modal');

    const records = JSON.parse(localStorage.getItem('koin_records') || '[]');
    const rec = records.find(r => r.id === currentViewingRecordId);
    if (!rec) return;

    const meta = categoryMetaMap[rec.category] || { parent: '購物', icon: 'tag', bgClass: 'i-shopping' };
    const isExpense = (rec.type === '支出' || rec.type === '應付款項');

    const iconWrapper = document.getElementById('edit-rec-icon-wrapper');
    const catNameEl = document.getElementById('edit-rec-cat-name');
    const subAmtEl = document.getElementById('edit-rec-sub-amount');
    const iconEl = document.getElementById('edit-rec-icon');
    const amountInput = document.getElementById('edit-rec-amount');
    const btnAcc = document.getElementById('edit-btn-account');
    const btnProj = document.getElementById('edit-btn-project');
    const btnDate = document.getElementById('edit-btn-date');
    const btnTime = document.getElementById('edit-btn-time');
    const noteInput = document.getElementById('edit-rec-note');

    if (iconWrapper) iconWrapper.className = `cate-icon-wrapper ${meta.bgClass}`;
    if (catNameEl) catNameEl.innerText = rec.category;
    if (subAmtEl) {
        subAmtEl.innerText = `${isExpense ? '$' : '+$'}${parseFloat(rec.amount).toLocaleString()}`;
        subAmtEl.style.color = isExpense ? '#fb7185' : '#4ade80';
    }
    if (iconEl) iconEl.setAttribute('data-lucide', meta.icon);
    if (amountInput) amountInput.value = rec.amount;
    if (btnAcc) btnAcc.innerText = rec.account || '錢包';
    if (btnProj) btnProj.innerText = rec.project || '生活開銷';
    if (btnDate) btnDate.innerText = rec.date || _todayStr;
    if (btnTime) btnTime.innerText = rec.time || '12:00';
    if (noteInput) noteInput.value = rec.note || '';

    // 反填商家、標籤與進階設定
    window._editingMerchant = rec.merchant || '';
    window._editingTags = Array.isArray(rec.tags) ? [...rec.tags] : [];
    window._editingAdvType = rec.advType || 'single';

    updateEditMerchantUI();
    renderEditQuickMerchantsBar();
    updateEditTagsUI();
    updateEditAdvLabel();

    showPage('page-edit-record');
}

function openEditRecordAccountPicker() {
    filterRecordAccounts('');
    window._isEditingPicker = true;
    openModal('record-account-modal');
}

function openEditRecordProjectPicker() {
    filterRecordProjects('');
    window._isEditingPicker = true;
    openModal('record-project-modal');
}

function openEditRecordCalendar() {
    window._isEditingPicker = true;
    openRecordCalendar();
}

function openEditRecordTimePicker() {
    window._isEditingPicker = true;
    openRecordTimePicker();
}

/**
 * 儲存修改後的記錄（包含金額差額、商家、標籤與進階設定）
 */
function saveEditedRecord() {
    const newAmount = parseFloat(document.getElementById('edit-rec-amount').value) || 0;
    const newNote = document.getElementById('edit-rec-note').value.trim();
    const newAccountName = document.getElementById('edit-btn-account').innerText.trim();
    const newProjectName = document.getElementById('edit-btn-project').innerText.trim();
    const newDate = document.getElementById('edit-btn-date').innerText.trim();
    const newTime = document.getElementById('edit-btn-time').innerText.trim();

    if (newAmount <= 0) {
        alert('請輸入大於 0 的有效金額！');
        return;
    }

    let records = JSON.parse(localStorage.getItem('koin_records')) || [];
    let accounts = JSON.parse(localStorage.getItem('koin_accounts')) || [];

    const targetIdx = records.findIndex(r => r.id === currentViewingRecordId);
    if (targetIdx === -1) return;

    const oldRecord = records[targetIdx];
    const oldAmount = parseFloat(oldRecord.amount) || 0;
    const oldAccountName = oldRecord.account;
    const recordType = oldRecord.type || '支出';

    let oldAcc = accounts.find(a => a.name === oldAccountName);
    let newAcc = accounts.find(a => a.name === newAccountName);

    if (recordType === '支出' || recordType === '應付款項') {
        if (oldAcc) oldAcc.amount = (parseFloat(oldAcc.amount) || 0) + oldAmount;
        if (newAcc) newAcc.amount = (parseFloat(newAcc.amount) || 0) - newAmount;
    } else if (recordType === '收入' || recordType === '應收款項') {
        if (oldAcc) oldAcc.amount = (parseFloat(oldAcc.amount) || 0) - oldAmount;
        if (newAcc) newAcc.amount = (parseFloat(newAcc.amount) || 0) + newAmount;
    }

    records[targetIdx].amount = newAmount;
    records[targetIdx].note = newNote;
    records[targetIdx].account = newAccountName;
    records[targetIdx].project = newProjectName;
    records[targetIdx].date = newDate;
    records[targetIdx].time = newTime;
    records[targetIdx].merchant = window._editingMerchant || '';
    records[targetIdx].tags = [...(window._editingTags || [])];
    records[targetIdx].advType = window._editingAdvType || 'single';

    localStorage.setItem('koin_records', JSON.stringify(records));
    localStorage.setItem('koin_accounts', JSON.stringify(accounts));

    const toast = document.getElementById('save-success-toast');
    if (toast) {
        toast.style.display = 'flex';
        setTimeout(() => {
            toast.style.display = 'none';
            showPage('page-calendar');
            renderAccountOverview();
            renderDailyDetailsList();
            if (typeof renderTrendsPage === 'function') renderTrendsPage();
            if (typeof renderProjectsPage === 'function') renderProjectsPage();
        }, 500);
    } else {
        showPage('page-calendar');
        renderAccountOverview();
        renderDailyDetailsList();
    }
}

/**
 * 摘要彈窗點擊垃圾桶【刪除此筆記錄】並自動回滾餘額
 */
function deleteCurrentViewingRecord() {
    if (confirm('確定要刪除這筆記帳紀錄嗎？刪除後無法復原。')) {
        let records = JSON.parse(localStorage.getItem('koin_records')) || [];
        let accounts = JSON.parse(localStorage.getItem('koin_accounts')) || [];

        const targetRecord = records.find(r => r.id === currentViewingRecordId);
        if (targetRecord) {
            const amount = parseFloat(targetRecord.amount) || 0;
            const targetAcc = accounts.find(a => a.name === targetRecord.account);
            
            if (targetAcc) {
                if (targetRecord.type === '支出' || targetRecord.type === '應付款項') {
                    targetAcc.amount = (parseFloat(targetAcc.amount) || 0) + amount;
                } else if (targetRecord.type === '收入' || targetRecord.type === '應收款項') {
                    targetAcc.amount = (parseFloat(targetAcc.amount) || 0) - amount;
                }
                localStorage.setItem('koin_accounts', JSON.stringify(accounts));
            }
        }

        records = records.filter(r => r.id !== currentViewingRecordId);
        localStorage.setItem('koin_records', JSON.stringify(records));

        closeModal('record-summary-modal');
        renderDailyDetailsList();
        renderAccountOverview();
        if (typeof renderTrendsPage === 'function') renderTrendsPage();
    }
}

/**
 * 重置新增記錄表單四個按鈕的預設顯示內容與計算機狀態
 */
function resetRecordFormButtons() {
    recordCalcExpression = '';
    const amountDisplay = document.getElementById('record-amount-display');
    const subAmountEl = document.getElementById('selected-card-amount-sub');
    if (amountDisplay) amountDisplay.innerText = '0';
    if (subAmountEl) subAmountEl.innerText = '$0';

    const btnAcc = document.getElementById('btn-select-account');
    const btnProj = document.getElementById('btn-select-project');
    const btnDate = document.getElementById('btn-select-date');
    const btnTime = document.getElementById('btn-select-time');

    if (btnAcc) btnAcc.innerText = recordState.account || '錢包';
    if (btnProj) btnProj.innerText = recordState.project || '生活開銷';
    if (btnDate) btnDate.innerText = '今天';
    if (btnTime) btnTime.innerText = '現在';
}

// ==========================================
// 4 大選取模組：帳戶 / 專案 / 日期 / 時間
// ==========================================

function openRecordAccountPicker() {
    filterRecordAccounts('');
    window._isEditingPicker = false;
    openModal('record-account-modal');
}

function filterRecordAccounts(keyword) {
    const container = document.getElementById('record-account-options');
    if (!container) return;
    container.innerHTML = '';

    let accounts = JSON.parse(localStorage.getItem('koin_accounts')) || [];
    if (accounts.length === 0) {
        accounts = [{ name: '錢包', group: '現金' }];
    }

    const filtered = accounts.filter(acc => acc.name.toLowerCase().includes(keyword.toLowerCase()));

    if (filtered.length === 0) {
        container.innerHTML = '<div class="option-item" style="color:#8a8a8e; text-align:center; padding:15px;">找不到相符帳戶</div>';
        return;
    }

    filtered.forEach(acc => {
        container.insertAdjacentHTML('beforeend', `
            <div class="option-item" onclick="selectRecordAccount('${acc.name}')" style="padding: 14px 16px; cursor: pointer; color: #ffffff; border-bottom: 1px solid rgba(255,255,255,0.05); display: flex; justify-content: space-between; align-items: center;">
                <span>${acc.name}</span>
                <small style="color: #8e8e93;">${acc.group || '現金'}</small>
            </div>
        `);
    });
}

function selectRecordAccount(name) {
    if (window._isEditingPicker) {
        const btn = document.getElementById('edit-btn-account');
        if (btn) btn.innerText = name;
        window._isEditingPicker = false;
    } else {
        if (typeof recordState !== 'undefined') recordState.account = name;
        const btn = document.getElementById('btn-select-account');
        if (btn) btn.innerText = name;
    }
    closeModal('record-account-modal');
}

function openRecordProjectPicker() {
    filterRecordProjects('');
    window._isEditingPicker = false;
    openModal('record-project-modal');
}

function filterRecordProjects(keyword) {
    const container = document.getElementById('record-project-options');
    if (!container) return;
    container.innerHTML = '';

    const projects = JSON.parse(localStorage.getItem('koin_projects')) || [];

    if ('生活開銷'.includes(keyword)) {
        container.insertAdjacentHTML('beforeend', `
            <div class="option-item" onclick="selectRecordProject('生活開銷')" style="padding: 14px 16px; cursor: pointer; color: #ffffff; border-bottom: 1px solid rgba(255,255,255,0.05);">
                生活開銷
            </div>
        `);
    }

    const filtered = projects.filter(proj => proj.name.toLowerCase().includes(keyword.toLowerCase()));
    filtered.forEach(proj => {
        if (proj.name !== '生活開銷') {
            container.insertAdjacentHTML('beforeend', `
                <div class="option-item" onclick="selectRecordProject('${proj.name}')" style="padding: 14px 16px; cursor: pointer; color: #ffffff; border-bottom: 1px solid rgba(255,255,255,0.05);">
                    ${proj.name}
                </div>
            `);
        }
    });
}

function selectRecordProject(name) {
    if (window._isEditingPicker) {
        const btn = document.getElementById('edit-btn-project');
        if (btn) btn.innerText = name;
        window._isEditingPicker = false;
    } else {
        if (typeof recordState !== 'undefined') recordState.project = name;
        const btn = document.getElementById('btn-select-project');
        if (btn) btn.innerText = name;
    }
    closeModal('record-project-modal');
}

let calendarDisplayDate = new Date();

function openRecordCalendar() {
    calendarDisplayDate = new Date();
    renderDynamicRecordCalendar();
    openModal('record-calendar-modal');
}

function changeRecordMonth(direction) {
    calendarDisplayDate.setMonth(calendarDisplayDate.getMonth() + direction);
    renderDynamicRecordCalendar();
}

function renderDynamicRecordCalendar() {
    const year = calendarDisplayDate.getFullYear();
    const month = calendarDisplayDate.getMonth();

    const titleEl = document.getElementById('calendar-month-year-title');
    if (titleEl) {
        titleEl.innerText = `${year} 年 ${String(month + 1).padStart(2, '0')} 月`;
    }

    const gridContainer = document.getElementById('record-calendar-grid');
    if (!gridContainer) return;
    gridContainer.innerHTML = '';

    const firstDayIndex = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();

    for (let i = 0; i < firstDayIndex; i++) {
        gridContainer.insertAdjacentHTML('beforeend', `<div></div>`);
    }

    const today = new Date();
    for (let day = 1; day <= totalDays; day++) {
        const isToday = (year === today.getFullYear() && month === today.getMonth() && day === today.getDate());
        const todayStyle = isToday ? 'border: 2px solid #5d5dff; font-weight: bold; color: #5d5dff;' : 'color: #ffffff;';
        const dateStr = `${year}/${String(month + 1).padStart(2, '0')}/${String(day).padStart(2, '0')}`;
        
        gridContainer.insertAdjacentHTML('beforeend', `
            <div onclick="selectRecordCalendarDate('${dateStr}', '${month + 1}/${day}')" 
                 style="padding: 10px 0; cursor: pointer; border-radius: 50%; font-size: 14px; text-align: center; ${todayStyle}">
                ${day}
            </div>
        `);
    }
}

function selectRecordCalendarDate(fullDate, displayDate) {
    if (window._isEditingPicker) {
        const btn = document.getElementById('edit-btn-date');
        if (btn) btn.innerText = fullDate;
        window._isEditingPicker = false;
    } else {
        if (typeof recordState !== 'undefined') recordState.date = fullDate;
        const dateBtn = document.getElementById('btn-select-date');
        if (dateBtn) dateBtn.innerText = displayDate;
    }
    closeModal('record-calendar-modal');
}

function openRecordTimePicker() {
    const now = new Date();
    const hrInput = document.getElementById('input-record-hour');
    const minInput = document.getElementById('input-record-minute');
    
    if (hrInput) hrInput.value = now.getHours();
    if (minInput) minInput.value = now.getMinutes();
    
    openModal('record-time-modal');
}

function confirmRecordTime() {
    const hrInput = document.getElementById('input-record-hour');
    const minInput = document.getElementById('input-record-minute');
    const hr = hrInput ? hrInput.value : '12';
    const min = minInput ? minInput.value : '00';
    const formattedTime = `${String(hr).padStart(2, '0')}:${String(min).padStart(2, '0')}`;

    if (window._isEditingPicker) {
        const btn = document.getElementById('edit-btn-time');
        if (btn) btn.innerText = formattedTime;
        window._isEditingPicker = false;
    } else {
        if (typeof recordState !== 'undefined') recordState.time = formattedTime;
        const timeBtn = document.getElementById('btn-select-time');
        if (timeBtn) timeBtn.innerText = formattedTime;
    }
    closeModal('record-time-modal');
}

// 進階設定頁籤切換 (支援新增頁與編輯頁共用)
function switchAdvancedTab(tabType) {
    if (window._isEditingPicker) {
        window._editingAdvType = tabType;
        updateEditAdvLabel();
    } else {
        recordState.advType = tabType;
    }

    document.querySelectorAll('#record-advanced-modal .detail-tab').forEach(t => t.classList.remove('active'));
    
    const paneSingle = document.getElementById('adv-pane-single');
    const paneCycle = document.getElementById('adv-pane-cycle');
    const paneInstall = document.getElementById('adv-pane-install');

    if (paneSingle) paneSingle.style.display = 'none';
    if (paneCycle) paneCycle.style.display = 'none';
    if (paneInstall) paneInstall.style.display = 'none';

    if (tabType === 'single') {
        const tab = document.getElementById('adv-tab-single');
        if (tab) tab.classList.add('active');
        if (paneSingle) paneSingle.style.display = 'block';
    } else if (tabType === 'cycle') {
        const tab = document.getElementById('adv-tab-cycle');
        if (tab) tab.classList.add('active');
        if (paneCycle) paneCycle.style.display = 'block';
    } else if (tabType === 'install') {
        const tab = document.getElementById('adv-tab-install');
        if (tab) tab.classList.add('active');
        if (paneInstall) paneInstall.style.display = 'block';
    }
}

function openEditRecordAdvancedModal() {
    window._isEditingPicker = true;
    switchAdvancedTab(window._editingAdvType || 'single');
    openModal('record-advanced-modal');
}

function updateEditAdvLabel() {
    const labelEl = document.getElementById('edit-adv-setting-label');
    if (!labelEl) return;
    const map = { single: '單次', cycle: '週期', install: '分期' };
    const text = map[window._editingAdvType || 'single'] || '單次';
    labelEl.innerText = `進階設定 (${text})`;
}

/**
 * ==========================================
 * 常用商家快捷模組與標籤系統 (支援新增與編輯雙模式)
 * ==========================================
 */

const defaultQuickMerchants = [
    { name: '7-ELEVEN', category: '飲料', icon: 'store' },
    { name: '全家', category: '飲料', icon: 'store' },
    { name: '路易莎', category: '飲料', icon: 'coffee' },
    { name: '錢都', category: '午餐', icon: 'utensils' },
    { name: '三媽臭臭鍋', category: '晚餐', icon: 'soup' },
    { name: 'QBurger', category: '早餐', icon: 'croissant' },
    { name: '麥當勞', category: '午餐', icon: 'utensils' },
    { name: 'UNIQLO', category: 'UNIQLO', icon: 'shirt' },
    { name: 'NET', category: 'NET', icon: 'shirt' },
    { name: '寶雅', category: '美妝保養', icon: 'shopping-bag' },
    { name: '全聯', category: '全聯', icon: 'shopping-cart' },
    { name: '悠遊卡加值', category: '悠遊卡', icon: 'credit-card' }
];

let selectedRecordMerchant = '';
let selectedRecordTags = [];
window._editingMerchant = '';
window._editingTags = [];
window._editingAdvType = 'single';

// 1. 新增頁快捷商家渲染
function renderQuickMerchantsBar() {
    const bar = document.getElementById('quick-merchants-bar');
    if (!bar) return;

    const savedMerchants = JSON.parse(localStorage.getItem('koin_merchants') || 'null') || defaultQuickMerchants;

    bar.innerHTML = savedMerchants.map(m => {
        const isSelected = (selectedRecordMerchant === m.name);
        const bgStyle = isSelected ? 'background: #5d5dff; color: #ffffff; border-color: #5d5dff;' : 'background: #2c2c3e; color: #d1d1d6; border-color: rgba(255,255,255,0.06);';
        return `
            <div onclick="applyQuickMerchant('${m.name}', '${m.category || ''}')" 
                 style="${bgStyle} border: 1px solid; padding: 6px 12px; border-radius: 16px; font-size: 12px; font-weight: 600; white-space: nowrap; cursor: pointer; display: flex; align-items: center; gap: 4px; transition: all 0.2s;">
                <span>${m.name}</span>
            </div>
        `;
    }).join('');
}

// 2. 編輯頁快捷商家渲染
function renderEditQuickMerchantsBar() {
    const bar = document.getElementById('edit-quick-merchants-bar');
    if (!bar) return;

    const savedMerchants = JSON.parse(localStorage.getItem('koin_merchants') || 'null') || defaultQuickMerchants;

    bar.innerHTML = savedMerchants.map(m => {
        const isSelected = (window._editingMerchant === m.name);
        const bgStyle = isSelected ? 'background: #5d5dff; color: #ffffff; border-color: #5d5dff;' : 'background: #2c2c3e; color: #d1d1d6; border-color: rgba(255,255,255,0.06);';
        return `
            <div onclick="applyEditQuickMerchant('${m.name}')" 
                 style="${bgStyle} border: 1px solid; padding: 6px 12px; border-radius: 16px; font-size: 12px; font-weight: 600; white-space: nowrap; cursor: pointer; display: flex; align-items: center; gap: 4px; transition: all 0.2s;">
                <span>${m.name}</span>
            </div>
        `;
    }).join('');
}

function applyQuickMerchant(merchantName, defaultCategory) {
    if (window._isEditingPicker) {
        applyEditQuickMerchant(merchantName);
        return;
    }
    selectedRecordMerchant = merchantName;
    updateRecordMerchantUI();
    renderQuickMerchantsBar();

    if (defaultCategory && typeof selectCategory === 'function') {
        selectCategory(defaultCategory);
    }
}

function applyEditQuickMerchant(merchantName) {
    window._editingMerchant = merchantName;
    updateEditMerchantUI();
    renderEditQuickMerchantsBar();
}

function updateRecordMerchantUI() {
    const displayEl = document.getElementById('record-merchant-display');
    if (displayEl) {
        displayEl.innerText = selectedRecordMerchant || '選擇商家';
        displayEl.style.color = selectedRecordMerchant ? '#ffffff' : '#8a8a8e';
    }
}

function updateEditMerchantUI() {
    const displayEl = document.getElementById('edit-record-merchant-display');
    if (displayEl) {
        displayEl.innerText = window._editingMerchant || '選擇商家';
        displayEl.style.color = window._editingMerchant ? '#ffffff' : '#8a8a8e';
    }
}

function openRecordMerchantPicker() {
    window._isEditingPicker = false;
    const input = document.getElementById('merchant-search-input');
    if (input) input.value = '';
    filterRecordMerchants('');
    openModal('record-merchant-modal');
}

function openEditRecordMerchantPicker() {
    window._isEditingPicker = true;
    const input = document.getElementById('merchant-search-input');
    if (input) input.value = '';
    filterRecordMerchants('');
    openModal('record-merchant-modal');
}

function filterRecordMerchants(keyword) {
    const container = document.getElementById('record-merchant-options');
    if (!container) return;

    const savedMerchants = JSON.parse(localStorage.getItem('koin_merchants') || 'null') || defaultQuickMerchants;
    const filtered = savedMerchants.filter(m => m.name.toLowerCase().includes(keyword.trim().toLowerCase()));

    container.innerHTML = filtered.map(m => `
        <div class="option-item" onclick="selectMerchantFromModal('${m.name}', '${m.category || ''}')" style="display: flex; justify-content: space-between; align-items: center;">
            <span>${m.name}</span>
            ${m.category ? `<span style="font-size: 11px; color: #8e8e93; background: rgba(255,255,255,0.06); padding: 2px 8px; border-radius: 6px;">${m.category}</span>` : ''}
        </div>
    `).join('');
}

function selectMerchantFromModal(name, category) {
    applyQuickMerchant(name, category);
    closeModal('record-merchant-modal');
}

function addCustomMerchantFromInput() {
    const input = document.getElementById('merchant-search-input');
    const name = (input ? input.value : '').trim();
    if (!name) return;

    const savedMerchants = JSON.parse(localStorage.getItem('koin_merchants') || 'null') || [...defaultQuickMerchants];
    if (!savedMerchants.some(m => m.name === name)) {
        savedMerchants.unshift({ name, category: (typeof recordState !== 'undefined' ? recordState.category : '') });
        localStorage.setItem('koin_merchants', JSON.stringify(savedMerchants));
    }
    applyQuickMerchant(name, '');
    closeModal('record-merchant-modal');
}

function clearRecordMerchant() {
    if (window._isEditingPicker) {
        window._editingMerchant = '';
        updateEditMerchantUI();
        renderEditQuickMerchantsBar();
    } else {
        selectedRecordMerchant = '';
        updateRecordMerchantUI();
        renderQuickMerchantsBar();
    }
    closeModal('record-merchant-modal');
}

// 標籤多選彈窗與渲染 (支援新增與編輯雙模式)
function openRecordTagPicker() {
    window._isEditingPicker = false;
    renderTagChips();
    openModal('record-tag-modal');
}

function openEditRecordTagPicker() {
    window._isEditingPicker = true;
    renderTagChips();
    openModal('record-tag-modal');
}

function renderTagChips() {
    const container = document.getElementById('record-tag-chips-container');
    if (!container) return;

    const savedTags = JSON.parse(localStorage.getItem('koin_tags') || '[]');
    const activeTagsList = window._isEditingPicker ? window._editingTags : selectedRecordTags;

    if (savedTags.length === 0) {
        container.innerHTML = `<span style="color: #8e8e93; font-size: 12px; width: 100%; text-align: center; padding: 10px 0;">尚未建立標籤，請在上方輸入新增</span>`;
        return;
    }

    container.innerHTML = savedTags.map(tag => {
        const isActive = activeTagsList.includes(tag);
        const style = isActive 
            ? 'background: #5d5dff; color: #ffffff; border: 1px solid #5d5dff;' 
            : 'background: #2c2c3e; color: #8e8e93; border: 1px solid rgba(255,255,255,0.08);';
        return `
            <div onclick="toggleRecordTag('${tag}')" 
                 style="${style} padding: 8px 14px; border-radius: 20px; font-size: 13px; font-weight: 600; cursor: pointer; transition: all 0.15s;">
                # ${tag}
            </div>
        `;
    }).join('');
}

function toggleRecordTag(tag) {
    const targetArr = window._isEditingPicker ? window._editingTags : selectedRecordTags;
    const idx = targetArr.indexOf(tag);
    if (idx > -1) {
        targetArr.splice(idx, 1);
    } else {
        targetArr.push(tag);
    }
    renderTagChips();
    if (window._isEditingPicker) updateEditTagsUI();
    else updateRecordTagsUI();
}

function addCustomTag() {
    const input = document.getElementById('custom-tag-input');
    const newTag = (input ? input.value : '').trim();
    if (!newTag) return;

    const savedTags = JSON.parse(localStorage.getItem('koin_tags') || '[]');
    if (!savedTags.includes(newTag)) {
        savedTags.unshift(newTag);
        localStorage.setItem('koin_tags', JSON.stringify(savedTags));
    }

    const targetArr = window._isEditingPicker ? window._editingTags : selectedRecordTags;
    if (!targetArr.includes(newTag)) {
        targetArr.push(newTag);
    }
    input.value = '';
    renderTagChips();
    if (window._isEditingPicker) updateEditTagsUI();
    else updateRecordTagsUI();
}

function clearRecordTags() {
    if (window._isEditingPicker) {
        window._editingTags = [];
        updateEditTagsUI();
    } else {
        selectedRecordTags = [];
        updateRecordTagsUI();
    }
    renderTagChips();
}

function updateRecordTagsUI() {
    const displayEl = document.getElementById('record-tags-display');
    if (!displayEl) return;

    if (selectedRecordTags.length === 0) {
        displayEl.innerText = '選擇標籤';
        displayEl.style.color = '#8a8a8e';
    } else if (selectedRecordTags.length === 1) {
        displayEl.innerText = `#${selectedRecordTags[0]}`;
        displayEl.style.color = '#ffffff';
    } else {
        displayEl.innerText = `#${selectedRecordTags[0]} (+${selectedRecordTags.length - 1})`;
        displayEl.style.color = '#ffffff';
    }
}

function updateEditTagsUI() {
    const displayEl = document.getElementById('edit-record-tags-display');
    if (!displayEl) return;

    if (!window._editingTags || window._editingTags.length === 0) {
        displayEl.innerText = '選擇標籤';
        displayEl.style.color = '#8a8a8e';
    } else if (window._editingTags.length === 1) {
        displayEl.innerText = `#${window._editingTags[0]}`;
        displayEl.style.color = '#ffffff';
    } else {
        displayEl.innerText = `#${window._editingTags[0]} (+${window._editingTags.length - 1})`;
        displayEl.style.color = '#ffffff';
    }
}

function resetMerchantAndTagsState() {
    selectedRecordMerchant = '';
    selectedRecordTags = [];
    updateRecordMerchantUI();
    updateRecordTagsUI();
    renderQuickMerchantsBar();
}

/**
 * ==========================================
 * 完整資料庫 ZIP 打包備份與還原引擎 (JSZip)
 * ==========================================
 */

/**
 * 1. 將本機所有設定與記帳資料打包成單一 .zip 壓縮檔下載
 */
async function backupAllDataToZIP() {
    if (typeof JSZip === 'undefined') {
        alert('ZIP 壓縮元件尚未載入完成，請檢查網路連線後重試！');
        return;
    }

    try {
        const zip = new JSZip();

        // 收集所有 Koin 相關的 localStorage 資料
        const backupKeys = [
            'koin_accounts',
            'koin_records',
            'koin_projects',
            'koin_merchants',
            'koin_tags'
        ];

        const metaInfo = {
            app: 'Koin記帳',
            version: '1.0',
            exportedAt: new Date().toISOString(),
            includedKeys: []
        };

        backupKeys.forEach(key => {
            const rawData = localStorage.getItem(key);
            if (rawData !== null) {
                // 格式化 JSON 存入壓縮檔內的獨立檔案，方便日後檢視或手動編輯
                const formatted = JSON.stringify(JSON.parse(rawData), null, 2);
                zip.file(`${key}.json`, formatted);
                metaInfo.includedKeys.push(key);
            }
        });

        // 寫入備份中繼資訊檔
        zip.file('backup_meta.json', JSON.stringify(metaInfo, null, 2));

        // 產生 ZIP 二進位檔 (DEFLATE 壓縮)
        const blob = await zip.generateAsync({
            type: 'blob',
            compression: 'DEFLATE',
            compressionOptions: { level: 6 }
        });

        // 觸發瀏覽器下載
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const now = new Date();
        const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;

        a.href = url;
        a.setAttribute('download', `Koin_完整備份_${stamp}.zip`);
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    } catch (err) {
        console.error('ZIP 備份失敗:', err);
        alert('建立 ZIP 備份檔時發生錯誤，請稍後再試。');
    }
}

/**
 * 2. 觸發隱藏的 ZIP 檔案選取視窗
 */
function triggerZIPRestore() {
    const fileInput = document.getElementById('zip-restore-input');
    if (fileInput) {
        fileInput.value = '';
        fileInput.click();
    }
}

/**
 * 3. 讀取使用者選取的 .zip 檔案，解壓縮驗證並還原至 localStorage
 */
async function handleZIPRestoreUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (typeof JSZip === 'undefined') {
        alert('ZIP 解壓縮元件尚未載入，請檢查網路連線！');
        return;
    }

    if (!confirm('還原 ZIP 備份將會「覆蓋」目前本機的所有帳戶、專案與記帳資料，確定要繼續嗎？')) {
        return;
    }

    try {
        const zip = await JSZip.loadAsync(file);
        const validKeys = [
            'koin_accounts',
            'koin_records',
            'koin_projects',
            'koin_merchants',
            'koin_tags'
        ];

        let restoredCount = 0;

        for (const key of validKeys) {
            const zipEntry = zip.file(`${key}.json`);
            if (zipEntry) {
                const contentStr = await zipEntry.async('string');
                // 驗證是否為合法 JSON 格式後再寫入
                const parsedData = JSON.parse(contentStr);
                localStorage.setItem(key, JSON.stringify(parsedData));
                restoredCount++;
            }
        }

        if (restoredCount === 0) {
            alert('還原失敗：此 ZIP 壓縮檔內找不到有效的 Koin 備份資料（.json）。');
            return;
        }

        // 刷新全域所有頁面畫面與數據
        renderAccountOverview();
        renderDailyDetailsList();
        if (typeof renderProjectsPage === 'function') renderProjectsPage();
        if (typeof refreshCurrentTrendsView === 'function') refreshCurrentTrendsView();
        if (typeof resetMerchantAndTagsState === 'function') resetMerchantAndTagsState();

        alert(`ZIP 備份還原成功！共還原 ${restoredCount} 項資料模組。`);
        showPage('page-overview');
    } catch (err) {
        console.error('ZIP 還原錯誤:', err);
        alert('還原失敗：ZIP 檔案已損壞或內容格式不正確。');
    }
}

/**
 * ==========================================
 * 調整餘額頁 (Adjust Balance) 與專用計算機引擎
 * ==========================================
 */
let adjCalcExpression = ''; // 儲存使用者輸入的數字或四則算式字串

/**
 * 開啟「調整餘額頁」並初始化當前帳戶資料與系統時間
 */
function openAdjustBalancePage() {
    const savedAccounts = JSON.parse(localStorage.getItem('koin_accounts')) || [];
    const acc = savedAccounts[currentActiveAccountIndex];
    if (!acc) return;

    adjCalcExpression = '';

    const curBal = parseFloat(acc.amount) || 0;
    const isNeg = curBal < 0;
    const balText = `${isNeg ? '-' : '+'}$${Math.abs(curBal).toLocaleString()}`;

    const nameEl = document.getElementById('adj-acc-name');
    const curBalEl = document.getElementById('adj-current-balance');
    const targetEl = document.getElementById('adj-target-display');
    const diffEl = document.getElementById('adj-diff-preview');
    const noteEl = document.getElementById('adj-note-input');

    if (nameEl) nameEl.innerText = acc.name;
    if (curBalEl) {
        curBalEl.innerText = balText;
        curBalEl.style.color = isNeg ? '#fb7185' : '#4ade80';
    }
    if (targetEl) targetEl.innerText = '';
    if (diffEl) diffEl.innerText = '';
    if (noteEl) noteEl.value = '';

    // 填入系統當下日期與時間
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const dateStr = `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())}`;
    const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

    if (document.getElementById('adj-date-display')) document.getElementById('adj-date-display').innerText = dateStr;
    if (document.getElementById('adj-time-display')) document.getElementById('adj-time-display').innerText = timeStr;

    showPage('page-adjust-balance');
}

/**
 * 安全計算四則運算算式 (支援 + - × ÷ 與負數開頭)
 */
function evaluateAdjExpression(expr) {
    if (!expr || expr.trim() === '') return null;
    // 去除結尾多餘的運算符號
    let clean = expr.replace(/[+\-×÷.]+$/, '');
    if (!clean) return null;

    // 轉換乘除符號為標準 JS 運算子，並只允許數字、小數點與加減乘除
    const jsExpr = clean.replace(/×/g, '*').replace(/÷/g, '/');
    if (!/^[0-9+\-*/.() ]+$/.test(jsExpr)) return null;

    try {
        const result = Function(`"use strict"; return (${jsExpr})`)();
        return (typeof result === 'number' && isFinite(result)) ? Math.round(result * 100) / 100 : null;
    } catch (e) {
        return null;
    }
}

/**
 * 處理調整餘額專用計算機按鍵點擊
 */
function pressAdjCalc(key) {
    const operators = ['+', '-', '×', '÷'];

    if (key === 'C') {
        adjCalcExpression = '';
    } else if (key === 'backspace') {
        adjCalcExpression = adjCalcExpression.slice(0, -1);
    } else if (key === 'eval') {
        const evaluated = evaluateAdjExpression(adjCalcExpression);
        if (evaluated !== null) {
            adjCalcExpression = String(evaluated);
        }
    } else if (operators.includes(key)) {
        if (adjCalcExpression === '') {
            // 允許以負號開頭輸入負數餘額 (例如信用卡負債 -5000)
            if (key === '-') adjCalcExpression = '-';
        } else {
            const lastChar = adjCalcExpression.slice(-1);
            if (operators.includes(lastChar)) {
                adjCalcExpression = adjCalcExpression.slice(0, -1) + key;
            } else {
                adjCalcExpression += key;
            }
        }
    } else if (key === '.') {
        // 避免同一組數字出現兩個小數點
        const parts = adjCalcExpression.split(/[+\-×÷]/);
        const lastNum = parts[parts.length - 1];
        if (!lastNum.includes('.')) {
            adjCalcExpression += (lastNum === '' ? '0.' : '.');
        }
    } else {
        // 數字鍵 0~9 或 00
        if (adjCalcExpression === '0' && (key === '0' || key === '00')) return;
        if (adjCalcExpression === '0' && key !== '0' && key !== '00') {
            adjCalcExpression = key;
        } else {
            adjCalcExpression += key;
        }
    }

    updateAdjCalcDisplay();
}

/**
 * 即時更新「調整後餘額」顯示與「差額預覽」
 */
function updateAdjCalcDisplay() {
    const targetEl = document.getElementById('adj-target-display');
    const diffEl = document.getElementById('adj-diff-preview');
    if (!targetEl) return;

    // 若為純數字則加上千分位逗號顯示；若為算式則直接顯示算式
    if (/^-?\d+(\.\d+)?$/.test(adjCalcExpression)) {
        const num = parseFloat(adjCalcExpression);
        const hasTrailingDot = adjCalcExpression.endsWith('.');
        const formatted = (num < 0 ? '-' : '') + '$' + Math.abs(num).toLocaleString() + (hasTrailingDot ? '.' : '');
        targetEl.innerText = formatted;
    } else {
        targetEl.innerText = adjCalcExpression;
    }

    // 即時預覽與當前餘額的差額
    if (diffEl) {
        const savedAccounts = JSON.parse(localStorage.getItem('koin_accounts')) || [];
        const acc = savedAccounts[currentActiveAccountIndex];
        const evaluated = evaluateAdjExpression(adjCalcExpression);
        if (acc && evaluated !== null) {
            const curBal = parseFloat(acc.amount) || 0;
            const diff = evaluated - curBal;
            if (diff === 0) {
                diffEl.innerText = '餘額無變動';
                diffEl.style.color = '#8e8e93';
            } else {
                diffEl.innerText = `差額 ${diff > 0 ? '+' : '-'}$${Math.abs(diff).toLocaleString()}`;
                diffEl.style.color = diff > 0 ? '#4ade80' : '#fb7185';
            }
        } else {
            diffEl.innerText = '';
        }
    }
}

/**
 * 點擊日期列：快速修改調整餘額日期
 */
function openAdjustBalanceDatePicker() {
    const dateEl = document.getElementById('adj-date-display');
    const curVal = dateEl ? dateEl.innerText.trim() : '';
    const input = prompt('請輸入日期 (格式 YYYY/MM/DD)：', curVal);
    if (input && /^\d{4}\/\d{1,2}\/\d{1,2}$/.test(input.trim())) {
        const parts = input.trim().split('/');
        const formatted = `${parts[0]}/${parts[1].padStart(2, '0')}/${parts[2].padStart(2, '0')}`;
        if (dateEl) dateEl.innerText = formatted;
    }
}

/**
 * 點擊時間列：快速修改調整餘額時間
 */
function openAdjustBalanceTimePicker() {
    const timeEl = document.getElementById('adj-time-display');
    const curVal = timeEl ? timeEl.innerText.trim() : '';
    const input = prompt('請輸入時間 (格式 HH:MM)：', curVal);
    if (input && /^\d{1,2}:\d{1,2}$/.test(input.trim())) {
        const parts = input.trim().split(':');
        const formatted = `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
        if (timeEl) timeEl.innerText = formatted;
    }
}

/**
 * 儲存調整後餘額：更新帳戶金額 + 自動寫入一筆「餘額調整」明細紀錄
 */
function saveAdjustedBalance() {
    const targetAmount = evaluateAdjExpression(adjCalcExpression);
    if (targetAmount === null) {
        alert('請先輸入調整後的目標餘額！');
        return;
    }

    let savedAccounts = JSON.parse(localStorage.getItem('koin_accounts')) || [];
    const acc = savedAccounts[currentActiveAccountIndex];
    if (!acc) return;

    const currentBalance = parseFloat(acc.amount) || 0;
    const diffAmount = targetAmount - currentBalance;

    if (diffAmount === 0) {
        showPage('page-account-detail');
        return;
    }

    const adjDate = (document.getElementById('adj-date-display')?.innerText || '').trim();
    const adjTime = (document.getElementById('adj-time-display')?.innerText || '').trim();
    const adjNote = (document.getElementById('adj-note-input')?.value || '').trim();

    // 1. 更新帳戶餘額為目標金額
    acc.amount = targetAmount;
    localStorage.setItem('koin_accounts', JSON.stringify(savedAccounts));

    // 2. 自動寫入一筆「餘額調整」交易紀錄 (diffAmount 可為正或負，與帳戶明細頁統計條完美連動)
    const records = JSON.parse(localStorage.getItem('koin_records')) || [];
    records.push({
        id: Date.now(),
        type: '餘額調整',
        category: '餘額調整',
        amount: diffAmount,
        account: acc.name,
        project: '生活開銷',
        date: adjDate,
        time: adjTime,
        note: adjNote || `餘額調整 (${currentBalance.toLocaleString()} → ${targetAmount.toLocaleString()})`,
        merchant: '',
        tags: [],
        advType: 'single'
    });
    localStorage.setItem('koin_records', JSON.stringify(records));

    // 3. 刷新帳戶總覽、帳戶明細與報表
    renderAccountOverview();
    openAccountDetail(currentActiveAccountIndex);
    if (typeof refreshCurrentTrendsView === 'function') refreshCurrentTrendsView();
}

// ===== 帳戶資訊頁籤：開啟共用彈窗 =====
function openInfoGroupPicker() {
    _isEditingAccountInfo = true;
    openModal('group-picker-modal');
}

function openInfoCyclePicker() {
    _isEditingAccountInfo = true;
    const slider = document.getElementById('cycle-slider');
    if (slider) slider.value = _infoEditState.cycleDay || 31;
    updateCycleText(_infoEditState.cycleDay || 31);
    openModal('cycle-picker-modal');
}

function openInfoDueDateModal() {
    _isEditingAccountInfo = true;
    currentDueMode = _infoEditState.dueDateMode || 'fixed';
    selectedDueDay = _infoEditState.dueDateDay || 1;
    backToDueMode();
    openModal('due-date-modal');
}

function toggleInfoCreditFields() {
    const isCredit = document.getElementById('info-is-credit')?.checked;
    const extra = document.getElementById('info-credit-extra');
    if (extra) extra.style.display = isCredit ? 'block' : 'none';
}

function toggleInfoShareLimitFields() {
    const isShare = document.getElementById('info-share-limit')?.checked;
    _infoEditState.isShareLimit = !!isShare;
    const row = document.getElementById('info-share-limit-target-row');
    const limitInput = document.getElementById('info-credit-limit-input');
    if (row) row.style.display = isShare ? 'flex' : 'none';
    if (limitInput) {
        limitInput.disabled = !!isShare;
        limitInput.placeholder = isShare ? '依共用對象額度' : '例如 80000';
    }
}

function openInfoShareLimitModal() {
    _isEditingAccountInfo = true;
    const container = document.getElementById('share-limit-options');
    if (!container) return;

    const savedAccounts = JSON.parse(localStorage.getItem('koin_accounts')) || [];
    const currentAcc = savedAccounts[currentActiveAccountIndex];
    const currentName = currentAcc ? currentAcc.name : '';
    const creditAccounts = savedAccounts.filter(acc => acc.isCredit && acc.name !== currentName);

    if (creditAccounts.length === 0) {
        container.innerHTML = `<div class="option-item" style="color: #8e8e93; text-align: center; padding: 16px;">目前尚無其他信用帳戶可共用額度</div>`;
    } else {
        container.innerHTML = creditAccounts.map(acc => {
            const safeName = acc.name.replace(/'/g, "\\'");
            const limitVal = parseFloat(acc.creditLimit) || 0;
            return `
                <div class="option-item" onclick="selectShareLimitAccount('${safeName}', ${limitVal})" style="display: flex; justify-content: space-between; align-items: center;">
                    <span>${acc.name}</span>
                    <small style="color: #8e8e93;">額度 $${limitVal.toLocaleString()}</small>
                </div>
            `;
        }).join('');
    }
    openModal('share-limit-modal');
}

// ===== 覆寫 4 個共用選取確認函式，自動分辨「新增帳戶」或「編輯帳戶資訊」 =====
function selectGroup(name) {
    if (_isEditingAccountInfo) {
        _infoEditState.group = name;
        const el = document.getElementById('info-group');
        if (el) el.innerHTML = `${name} <i data-lucide="chevron-right" class="s-icon"></i>`;
        _isEditingAccountInfo = false;
    } else {
        const display = document.getElementById('selected-group-text');
        if (display) display.innerHTML = `${name} <i data-lucide="chevron-right" class="s-icon"></i>`;
    }
    closeModal('group-picker-modal');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function confirmCycle() {
    const slider = document.getElementById('cycle-slider');
    const val = slider ? parseInt(slider.value, 10) : 31;

    if (_isEditingAccountInfo) {
        _infoEditState.cycleDay = val;
        const el = document.getElementById('info-cycle');
        if (el) el.innerHTML = `${getAccountCycleRange(val)} <i data-lucide="chevron-right" class="s-icon"></i>`;
        _isEditingAccountInfo = false;
    } else {
        const text = (val === 31) ? '每月月底' : `每月 ${val} 號`;
        const displayEl = document.getElementById('main-cycle-display');
        if (displayEl) displayEl.innerHTML = `${text} <i data-lucide="chevron-right" class="s-icon"></i>`;
    }
    closeModal('cycle-picker-modal');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function confirmDueDate() {
    const labelText = (currentDueMode === 'fixed')
        ? `每月固定第 ${selectedDueDay} 日`
        : `結帳日後第 ${selectedDueDay} 日`;

    if (_isEditingAccountInfo) {
        _infoEditState.dueDateMode = currentDueMode;
        _infoEditState.dueDateDay = selectedDueDay;
        _infoEditState.dueDateText = labelText;
        const el = document.getElementById('info-due-date');
        if (el) el.innerHTML = `${labelText} <i data-lucide="chevron-right" class="s-icon"></i>`;
        _isEditingAccountInfo = false;
    } else {
        selectedDueDateText = labelText;
        const dueDisplay = document.getElementById('due-date-display');
        if (dueDisplay) dueDisplay.innerHTML = `${labelText} <i data-lucide="chevron-right" class="s-icon"></i>`;
    }
    closeModal('due-date-modal');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function selectShareLimitAccount(name, limitVal) {
    if (_isEditingAccountInfo) {
        _infoEditState.shareLimitWith = name;
        const targetEl = document.getElementById('info-share-limit-target');
        const limitInput = document.getElementById('info-credit-limit-input');
        if (targetEl) targetEl.innerHTML = `${name} <i data-lucide="chevron-right" class="s-icon"></i>`;
        if (limitInput) limitInput.value = limitVal || '';
        _isEditingAccountInfo = false;
    } else {
        selectedShareLimitTarget = name;
        const displayEl = document.getElementById('share-limit-target-display');
        const limitInput = document.getElementById('in-credit-limit');
        if (displayEl) displayEl.innerHTML = `${name} <i data-lucide="chevron-right" class="s-icon"></i>`;
        if (limitInput) limitInput.value = limitVal || '';
    }
    closeModal('share-limit-modal');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// ===== 儲存「帳戶資訊」頁籤的所有變更並全域連動 =====
function saveAccountInfoChanges() {
    let savedAccounts = JSON.parse(localStorage.getItem('koin_accounts')) || [];
    const acc = savedAccounts[currentActiveAccountIndex];
    if (!acc) return;

    const oldName = acc.name;
    const oldInit = parseFloat(acc.initialAmount) || 0;
    const newName = (document.getElementById('info-name-input')?.value || '').trim();
    const newInit = parseFloat(document.getElementById('info-initial-input')?.value) || 0;
    const newIsCredit = !!document.getElementById('info-is-credit')?.checked;
    const newCreditLimit = newIsCredit ? (parseFloat(document.getElementById('info-credit-limit-input')?.value) || 0) : 0;
    const newIsShare = newIsCredit ? !!document.getElementById('info-share-limit')?.checked : false;
    const newShareWith = (newIsCredit && newIsShare) ? _infoEditState.shareLimitWith : '';

    if (!newName) {
        alert('帳戶名稱不可為空！');
        return;
    }
    if (newIsCredit && newIsShare && !newShareWith) {
        alert('已開啟額度共用，請選擇共用對象！');
        return;
    }

    // 同步依「初始金額差額」調整目前帳戶餘額，避免歷史記帳明細對不上
    const initDiff = newInit - oldInit;
    acc.name = newName;
    acc.group = _infoEditState.group;
    acc.initialAmount = newInit;
    acc.amount = (parseFloat(acc.amount) || 0) + initDiff;
    acc.cycleDay = _infoEditState.cycleDay;
    acc.isCredit = newIsCredit;
    acc.dueDateMode = newIsCredit && _infoEditState.dueDateText !== '尚未設定' ? _infoEditState.dueDateMode : null;
    acc.dueDateDay = newIsCredit && _infoEditState.dueDateText !== '尚未設定' ? _infoEditState.dueDateDay : null;
    acc.dueDateText = newIsCredit ? _infoEditState.dueDateText : '';
    acc.creditLimit = newCreditLimit;
    acc.isShareLimit = newIsShare;
    acc.shareLimitWith = newShareWith;

    localStorage.setItem('koin_accounts', JSON.stringify(savedAccounts));

    // 若帳戶有改名，同步更新所有歷史記帳紀錄裡的 account 欄位，以及共用該卡額度的其他信用卡
    if (oldName !== newName) {
        let records = JSON.parse(localStorage.getItem('koin_records')) || [];
        records.forEach(r => {
            if (r.account === oldName) r.account = newName;
        });
        localStorage.setItem('koin_records', JSON.stringify(records));

        savedAccounts.forEach(a => {
            if (a.shareLimitWith === oldName) a.shareLimitWith = newName;
        });
        localStorage.setItem('koin_accounts', JSON.stringify(savedAccounts));
    }

    // 刷新標題、首頁總覽、交易明細與報表
    document.getElementById('detail-acc-name').innerText = newName;
    const toast = document.getElementById('save-success-toast');
    if (toast) {
        toast.style.display = 'flex';
        setTimeout(() => { toast.style.display = 'none'; }, 500);
    }

    renderAccountOverview();
    renderAccountDetailTransactions();
    if (typeof refreshCurrentTrendsView === 'function') refreshCurrentTrendsView();
    if (typeof renderDailyDetailsList === 'function') renderDailyDetailsList();
}
