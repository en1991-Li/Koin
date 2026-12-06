/**
 * 專案模組核心邏輯整合 - projects.js
 */

// 全域專案檢視狀態
let currentDetailProjectName = '生活開銷';
let currentDetailPeriodOffset = 0;       // 0 = 當期, -1 = 上一期, +1 = 下一期
let currentProjectViewLevel = 'main';    // 'main' | 'transactions' | 'budget-config'
let currentSelectedProjectCategory = '全部'; // '全部' | '飲食' | '購物' ...

/**
 * 統一計算專案的起訖日期區間 (供專案總覽與專案明細頁共同呼叫，確保 100% 對齊)
 * @param {Object} project 專案設定物件
 * @param {Number} periodOffset 期數偏移量 (0 = 當期, -1 = 上一期, 1 = 下一期)
 */
function getProjectPeriodRange(project, periodOffset = 0) {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();
    const curDay = now.getDate();

    const period = (project && project.period) ? project.period : '每月';
    const type = (project && project.type) ? project.type : '重複循環';
    const rawStart = (project && project.startDate) ? String(project.startDate).trim() : '第 1 天';

    let startDate, endDate;

    if (period === '每 1 日') {
        startDate = new Date(curYear, curMonth, curDay + periodOffset);
        endDate = new Date(curYear, curMonth, curDay + periodOffset);
    } else if (period === '每 1 週') {
        const dayOfWeek = now.getDay(); // 0(日) ~ 6(六)
        const baseStartDay = curDay - dayOfWeek + (periodOffset * 7);
        startDate = new Date(curYear, curMonth, baseStartDay);
        endDate = new Date(curYear, curMonth, baseStartDay + 6);
    } else if (period === '每年') {
        const targetYear = curYear + periodOffset;
        startDate = new Date(targetYear, 0, 1);
        endDate = new Date(targetYear, 11, 31);
    } else {
        // 預設「每月」：解析起始日 (支援 "第 1 天" ~ "第 30 天" 與 "月底")
        if (rawStart === '月底') {
            const targetMonth = curMonth + periodOffset;
            startDate = new Date(curYear, targetMonth + 1, 0);
            endDate = new Date(curYear, targetMonth + 2, 0);
            endDate.setDate(endDate.getDate() - 1);
        } else {
            const match = rawStart.match(/\d+/);
            const startDayNum = match ? parseInt(match[0], 10) : 1;

            if (startDayNum <= 1) {
                const targetMonth = curMonth + periodOffset;
                startDate = new Date(curYear, targetMonth, 1);
                endDate = new Date(curYear, targetMonth + 1, 0);
            } else {
                // 自訂結算日 (例如：第 15 天 -> 本期為 15 號至下月 14 號)
                const baseMonthOffset = (curDay >= startDayNum ? 0 : -1) + periodOffset;
                const startM = curMonth + baseMonthOffset;

                const maxStartMonthDay = new Date(curYear, startM + 1, 0).getDate();
                startDate = new Date(curYear, startM, Math.min(startDayNum, maxStartMonthDay));

                const endM = startM + 1;
                const maxEndMonthDay = new Date(curYear, endM + 1, 0).getDate();
                endDate = new Date(curYear, endM, Math.min(startDayNum - 1, maxEndMonthDay));
            }
        }
    }

    startDate.setHours(0, 0, 0, 0);
    endDate.setHours(23, 59, 59, 999);

    const pad = (n) => String(n).padStart(2, '0');
    const sYFull = startDate.getFullYear();
    const sYShort = String(sYFull).slice(-2);
    const sM = pad(startDate.getMonth() + 1);
    const sD = pad(startDate.getDate());

    const eYFull = endDate.getFullYear();
    const eYShort = String(eYFull).slice(-2);
    const eM = pad(endDate.getMonth() + 1);
    const eD = pad(endDate.getDate());

    return {
        shortRange: `${sYShort}/${sM}/${sD} － ${eYShort}/${eM}/${eD}`,
        fullRange: `${sYFull}/${sM}/${sD} － ${eYFull}/${eM}/${eD}`,
        startDate,
        endDate
    };
}

/**
 * 依據專案名稱取得專案設定物件 (兼容預設「生活開銷」)
 */
function getProjectConfigByName(projectName) {
    const projects = JSON.parse(localStorage.getItem('koin_projects') || '[]');
    const found = projects.find(p => p.name === projectName);
    if (found) return found;

    return {
        id: 0,
        name: projectName || '生活開銷',
        currency: 'TWD',
        type: '重複循環',
        period: '每月',
        startDate: '第 1 天',
        icon: 'piggy-bank'
    };
}

/**
 * 篩選出指定專案在指定日期區間內的記帳紀錄
 */
function getRecordsInProjectPeriod(allRecords, projectName, rangeInfo) {
    return allRecords.filter(r => {
        const rProj = (r.project || '生活開銷').trim();
        if (rProj !== projectName || !r.date) return false;

        const parts = r.date.replace(/-/g, '/').split('/');
        if (parts.length !== 3) return false;

        const rDate = new Date(
            parseInt(parts[0], 10),
            parseInt(parts[1], 10) - 1,
            parseInt(parts[2], 10),
            12, 0, 0
        );
        return rDate >= rangeInfo.startDate && rDate <= rangeInfo.endDate;
    });
}

/**
 * 渲染專案總覽列表
 */
function renderProjectsPage() {
    const container = document.getElementById('projects-list-container');
    if (!container) return;

    const projects = JSON.parse(localStorage.getItem('koin_projects') || '[]');
    const records = JSON.parse(localStorage.getItem('koin_records') || '[]');

    // 過濾掉已封存專案，並檢查是否已手動自訂過「生活開銷」設定
    const activeCustomProjects = projects.filter(p => !p.isArchive && !p.isArchived && p.name !== '生活開銷');
    const lifeProjectConfig = getProjectConfigByName('生活開銷');
    const isLifeArchived = lifeProjectConfig.isArchive || lifeProjectConfig.isArchived;

    const displayList = [];
    if (!isLifeArchived) {
        displayList.push(lifeProjectConfig);
    }
    displayList.push(...activeCustomProjects);

    let html = `
        <div style="padding: 15px 15px 5px 15px; color: #8e8e93; font-size: 13px; font-weight: 700;">
            － 進行中 (${displayList.length})
        </div>
        <div class="form-group" style="background: #1c1c28; border-radius: 20px; padding: 0 16px; margin: 0 15px 15px 15px;">
    `;

    displayList.forEach((proj, idx) => {
        const rangeInfo = getProjectPeriodRange(proj, 0);
        const periodRecords = getRecordsInProjectPeriod(records, proj.name, rangeInfo);

        // 計算該期淨支出金額
        let outTotal = 0;
        periodRecords.forEach(r => {
            if (r.type === '支出' || r.type === '應付款項') {
                outTotal += (parseFloat(r.amount) || 0);
            }
        });

        const isLast = (idx === displayList.length - 1);
        const safeName = proj.name.replace(/'/g, "\\'");

        html += `
            <div class="form-row" style="display: flex; justify-content: space-between; align-items: center; padding: 16px 0; border-bottom: ${isLast ? 'none' : '1px solid rgba(255,255,255,0.05)'}; cursor: pointer;" onclick="openProjectDetail('${safeName}')">
                <div style="display: flex; align-items: center; gap: 14px;">
                    <div style="background: #2c2c3e; width: 44px; height: 44px; border-radius: 50%; display: flex; align-items: center; justify-content: center;">
                        <i data-lucide="${proj.icon || 'piggy-bank'}" style="width: 22px; height: 22px; color: #ffffff;"></i>
                    </div>
                    <div>
                        <div style="font-size: 16px; font-weight: 600; color: #ffffff;">${proj.name}</div>
                        <div style="font-size: 11px; color: #8e8e93; margin-top: 2px;">${rangeInfo.shortRange}</div>
                    </div>
                </div>
                <span style="font-weight: 700; font-size: 17px; color: ${outTotal > 0 ? '#fb7185' : '#4ade80'};">$${outTotal.toLocaleString()}</span>
            </div>
        `;
    });

    html += `</div>`;
    container.innerHTML = html;
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

/**
 * 開啟專案明細頁 (第一層：主預算列表，預設對齊當期區間 offset = 0)
 */
function openProjectDetail(projectName) {
    currentDetailProjectName = projectName;
    currentDetailPeriodOffset = 0;
    currentSelectedProjectCategory = '全部';
    currentProjectViewLevel = 'main';

    const subTabs = document.getElementById('proj-detail-sub-tabs');
    if (subTabs) subTabs.style.display = 'none';

    const mainView = document.getElementById('proj-view-main-budget');
    const transView = document.getElementById('proj-view-transactions');
    const configView = document.getElementById('proj-view-budget-config');

    if (mainView) mainView.style.display = 'block';
    if (transView) transView.style.display = 'none';
    if (configView) configView.style.display = 'none';

    renderProjectDetailView();
    showPage('page-project-detail');
}

/**
 * 從「未分配/未設定預算項目」點擊進入第二層
 */
function enterCategorySubLevel(categoryName) {
    currentSelectedProjectCategory = categoryName;

    const titleEl = document.getElementById('proj-detail-title');
    if (titleEl) {
        titleEl.innerText = categoryName;
    }

    enterProjectSubLevel('transactions');
}

/**
 * 進入第二層：交易明細 / 預算設定畫面
 */
function enterProjectSubLevel(targetTab) {
    currentProjectViewLevel = targetTab;

    const titleEl = document.getElementById('proj-detail-title');
    if (titleEl) {
        titleEl.innerText = (currentSelectedProjectCategory !== '全部') 
            ? currentSelectedProjectCategory 
            : currentDetailProjectName;
    }

    const subTabs = document.getElementById('proj-detail-sub-tabs');
    if (subTabs) subTabs.style.display = 'flex';

    const mainView = document.getElementById('proj-view-main-budget');
    if (mainView) mainView.style.display = 'none';

    switchProjectDetailTab(targetTab);
}

/**
 * 返回第一層：重置標題為專案名稱並隱藏次級頁籤
 */
function enterProjectSubLevelMain() {
    currentProjectViewLevel = 'main';
    currentSelectedProjectCategory = '全部';

    const titleEl = document.getElementById('proj-detail-title');
    if (titleEl) {
        titleEl.innerText = currentDetailProjectName;
    }

    const subTabs = document.getElementById('proj-detail-sub-tabs');
    if (subTabs) subTabs.style.display = 'none';

    const mainView = document.getElementById('proj-view-main-budget');
    const transView = document.getElementById('proj-view-transactions');
    const configView = document.getElementById('proj-view-budget-config');

    if (mainView) mainView.style.display = 'block';
    if (transView) transView.style.display = 'none';
    if (configView) configView.style.display = 'none';

    renderProjectDetailView();
}

/**
 * 處理專案明細頁頂部返回 `<` 點擊動作
 */
function handleProjectDetailBack() {
    if (currentProjectViewLevel === 'main') {
        showPage('page-projects');
    } else {
        enterProjectSubLevelMain();
    }
}

/**
 * 第二層頁籤切換：交易明細 vs 預算設定
 */
function switchProjectDetailTab(tabType) {
    currentProjectViewLevel = tabType;

    const tabTrans = document.getElementById('tab-proj-trans');
    const tabBudgetCfg = document.getElementById('tab-proj-budget-cfg');

    const viewTrans = document.getElementById('proj-view-transactions');
    const viewCfg = document.getElementById('proj-view-budget-config');

    if (tabTrans) tabTrans.classList.remove('active');
    if (tabBudgetCfg) tabBudgetCfg.classList.remove('active');

    if (viewTrans) viewTrans.style.display = 'none';
    if (viewCfg) viewCfg.style.display = 'none';

    if (tabType === 'transactions') {
        if (tabTrans) tabTrans.classList.add('active');
        if (viewTrans) viewTrans.style.display = 'block';
        renderProjectTransactionsList();
    } else if (tabType === 'budget-config') {
        if (tabBudgetCfg) tabBudgetCfg.classList.add('active');
        if (viewCfg) viewCfg.style.display = 'block';
        renderProjectBudgetConfigView();
    }

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

/**
 * 切換專案明細週期 (上期 / 下期)
 */
function changeProjectDetailMonth(dir) {
    currentDetailPeriodOffset += dir;
    renderProjectDetailView();
}

/**
 * 專案明細第一層：主預算列表動態計算與渲染引擎
 */
function renderProjectDetailView() {
    const titleEl = document.getElementById('proj-detail-title');
    const dateRangeEl = document.getElementById('proj-detail-date-range');
    const container = document.getElementById('proj-detail-categories-container');
    if (!container) return;

    if (titleEl) titleEl.innerText = currentDetailProjectName;

    // 取得該專案設定與對應期數的動態起訖日期
    const projectConfig = getProjectConfigByName(currentDetailProjectName);
    const rangeInfo = getProjectPeriodRange(projectConfig, currentDetailPeriodOffset);

    if (dateRangeEl) {
        dateRangeEl.innerText = rangeInfo.fullRange;
    }

    const records = JSON.parse(localStorage.getItem('koin_records') || '[]');
    const projRecords = getRecordsInProjectPeriod(records, currentDetailProjectName, rangeInfo);

    let outTotal = 0, outCount = 0;
    let inTotal = 0, inCount = 0;

    projRecords.forEach(r => {
        const amt = parseFloat(r.amount) || 0;
        if (r.type === '支出' || r.type === '應付款項') {
            outTotal += amt;
            outCount++;
        } else if (r.type === '收入' || r.type === '應收款項') {
            inTotal += amt;
            inCount++;
        }
    });

    const netTotal = inTotal - outTotal;
    const netText = netTotal === 0 ? '$0' : (netTotal > 0 ? `+$${netTotal.toLocaleString()}` : `-$${Math.abs(netTotal).toLocaleString()}`);

    if (document.getElementById('proj-detail-out-count')) document.getElementById('proj-detail-out-count').innerText = outCount;
    if (document.getElementById('proj-detail-out-total')) document.getElementById('proj-detail-out-total').innerText = `-$${outTotal.toLocaleString()}`;
    if (document.getElementById('proj-detail-in-count')) document.getElementById('proj-detail-in-count').innerText = inCount;
    if (document.getElementById('proj-detail-in-total')) document.getElementById('proj-detail-in-total').innerText = `$${inTotal.toLocaleString()}`;
    if (document.getElementById('proj-detail-total-count')) document.getElementById('proj-detail-total-count').innerText = projRecords.length;
    if (document.getElementById('proj-detail-net-total')) document.getElementById('proj-detail-net-total').innerText = netText;

    if (document.getElementById('proj-detail-budget-name')) document.getElementById('proj-detail-budget-name').innerText = currentDetailProjectName;
    if (document.getElementById('proj-detail-budget-count')) document.getElementById('proj-detail-budget-count').innerText = projRecords.length;
    if (document.getElementById('proj-detail-budget-amount')) document.getElementById('proj-detail-budget-amount').innerText = `$${outTotal.toLocaleString()}`;

    const categoryConfig = {
        '飲食': { icon: 'utensils', bg: 'i-eat' },
        '交通': { icon: 'car', bg: 'i-transport' },
        '娛樂': { icon: 'party-popper', bg: 'i-entertainment' },
        '購物': { icon: 'shopping-bag', bg: 'i-shopping' },
        '個人': { icon: 'user', bg: 'i-personal' },
        '醫療': { icon: 'stethoscope', bg: 'i-medical' },
        '家居': { icon: 'home', bg: 'i-home' },
        '家庭': { icon: 'users', bg: 'i-family' },
        '生活': { icon: 'coffee', bg: 'i-life' },
        '學習': { icon: 'book', bg: 'i-learn' },
        '其他': { icon: 'tag', bg: 'i-income-gold' }
    };

    const allCategories = ['飲食', '交通', '娛樂', '購物', '個人', '醫療', '家居', '家庭', '生活', '學習', '其他'];
    const categoryStats = {};

    allCategories.forEach(cat => {
        categoryStats[cat] = { count: 0, amount: 0 };
    });

    projRecords.forEach(r => {
        if (r.type !== '支出' && r.type !== '應付款項') return;
        const rawCat = r.category || '其他';
        let mainCat = rawCat;

        if (typeof categoryMetaMap !== 'undefined' && categoryMetaMap[rawCat]) {
            mainCat = categoryMetaMap[rawCat].parent || rawCat;
        }

        if (!categoryStats[mainCat]) categoryStats[mainCat] = { count: 0, amount: 0 };
        categoryStats[mainCat].count++;
        categoryStats[mainCat].amount += parseFloat(r.amount) || 0;
    });

    const activeCategories = [];
    const inactiveCategories = [];

    Object.keys(categoryStats).forEach(cat => {
        if (categoryStats[cat].count > 0) {
            activeCategories.push({ name: cat, ...categoryStats[cat] });
        } else {
            inactiveCategories.push({ name: cat, ...categoryStats[cat] });
        }
    });

    let listHTML = '';

    // 1. 未分配預算
    if (activeCategories.length > 0) {
        listHTML += `
            <div style="display: flex; justify-content: space-between; align-items: center; color: #8e8e93; font-size: 13px; font-weight: 700; margin-bottom: 8px; padding: 0 4px;">
                <span>未分配預算 <span style="background: #39394d; color: #a78bfa; padding: 1px 6px; border-radius: 10px; font-size: 10px;">${activeCategories.length}</span></span>
                <i data-lucide="chevron-up" style="width: 16px;"></i>
            </div>
            <div class="form-group" style="background: #1c1c28; border-radius: 16px; padding: 0 16px; margin-bottom: 20px;">
        `;

        activeCategories.forEach((cat, idx) => {
            const isLast = (idx === activeCategories.length - 1);
            const config = categoryConfig[cat.name] || { icon: 'tag', bg: 'i-income-gold' };

            listHTML += `
                <div class="form-row" style="display: flex; justify-content: space-between; align-items: center; padding: 14px 0; border-bottom: ${isLast ? 'none' : '1px solid rgba(255,255,255,0.05)'}; cursor: pointer;" onclick="enterCategorySubLevel('${cat.name}')">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <div class="cate-icon-wrapper ${config.bg}" style="width: 38px; height: 38px; margin: 0;">
                            <i data-lucide="${config.icon}"></i>
                        </div>
                        <div>
                            <div style="font-size: 15px; font-weight: 600; color: #fff;">${cat.name}</div>
                            <div style="font-size: 11px; color: #8e8e93;">${cat.count} 筆記錄</div>
                        </div>
                    </div>
                    <div style="text-align: right;">
                        <div style="color: #fb7185; font-size: 16px; font-weight: 700;">$${cat.amount.toLocaleString()}</div>
                        <div style="font-size: 10px; color: #8e8e93;">未分配</div>
                    </div>
                </div>
            `;
        });

        listHTML += `</div>`;
    }

    // 2. 未設定預算
    if (inactiveCategories.length > 0) {
        listHTML += `
            <div style="display: flex; justify-content: space-between; align-items: center; color: #8e8e93; font-size: 13px; font-weight: 700; margin-bottom: 8px; padding: 0 4px;">
                <span>未設定預算 <span style="background: #39394d; color: #5d5dff; padding: 1px 6px; border-radius: 10px; font-size: 10px;">${inactiveCategories.length}</span></span>
                <i data-lucide="chevron-up" style="width: 16px;"></i>
            </div>
            <div class="form-group" style="background: #1c1c28; border-radius: 16px; padding: 0 16px; margin-bottom: 20px;">
        `;

        inactiveCategories.forEach((cat, idx) => {
            const isLast = (idx === inactiveCategories.length - 1);
            const config = categoryConfig[cat.name] || { icon: 'tag', bg: 'i-income-gold' };

            listHTML += `
                <div class="form-row" style="display: flex; justify-content: space-between; align-items: center; padding: 14px 0; border-bottom: ${isLast ? 'none' : '1px solid rgba(255,255,255,0.05)'}; cursor: pointer;" onclick="enterCategorySubLevel('${cat.name}')">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <div class="cate-icon-wrapper ${config.bg}" style="width: 38px; height: 38px; margin: 0;">
                            <i data-lucide="${config.icon}"></i>
                        </div>
                        <div>
                            <div style="font-size: 15px; font-weight: 600; color: #fff;">${cat.name}</div>
                            <div style="font-size: 11px; color: #8e8e93;">0 筆記錄</div>
                        </div>
                    </div>
                    <div style="text-align: right;">
                        <div style="color: #4ade80; font-size: 16px; font-weight: 700;">$0</div>
                        <div style="font-size: 10px; color: #8e8e93;">未分配</div>
                    </div>
                </div>
            `;
        });

        listHTML += `</div>`;
    }

    container.innerHTML = listHTML;
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

/**
 * 第二層：預算詳細設定表單動態渲染
 */
function renderProjectBudgetConfigView() {
    const configContainer = document.getElementById('proj-view-budget-config');
    if (!configContainer) return;

    const isCategoryLevel = (currentSelectedProjectCategory !== '全部');
    const displayName = isCategoryLevel ? currentSelectedProjectCategory : currentDetailProjectName;
    const displayType = isCategoryLevel ? '分類' : '專案';

    const categoryConfig = {
        '飲食': { icon: 'utensils' },
        '交通': { icon: 'car' },
        '娛樂': { icon: 'party-popper' },
        '購物': { icon: 'shopping-bag' },
        '個人': { icon: 'user' },
        '醫療': { icon: 'stethoscope' },
        '家居': { icon: 'home' },
        '家庭': { icon: 'users' },
        '生活': { icon: 'coffee' },
        '學習': { icon: 'book' },
        '其他': { icon: 'tag' }
    };
    const displayIcon = isCategoryLevel ? (categoryConfig[currentSelectedProjectCategory]?.icon || 'tag') : 'wine';

    configContainer.innerHTML = `
        <div class="add-acc-hero" style="padding: 20px 0 10px;">
            <div class="icon-box" style="background: #2c2c3e; width: 70px; height: 70px; border-radius: 50%; margin-bottom: 0;">
                <i data-lucide="${displayIcon}" style="width: 36px; height: 36px; color: #fff;"></i>
            </div>
        </div>

        <div class="form-group" style="background: #1c1c28; border-radius: 20px; padding: 0 16px; margin-top: 15px;">
            <div class="form-row">
                <label style="color: #8e8e93; font-size: 14px;">預算類型</label>
                <span style="color: #8e8e93; font-size: 14px;">${displayType}</span>
            </div>
            <div class="form-row">
                <label style="font-size: 15px;">預算名稱</label>
                <span style="font-size: 15px; color: #fff;">${displayName}</span>
            </div>
            <div class="form-row">
                <label style="font-size: 15px;">主幣種</label>
                <span style="font-size: 15px; color: #8e8e93;">TWD</span>
            </div>
            <div class="form-row">
                <label style="font-size: 15px;">預算編列</label>
                <span style="font-size: 15px; color: #f59e0b; font-weight: 700;">$0</span>
            </div>
            <div class="form-row">
                <label style="font-size: 15px;">預算提醒</label>
                <span style="font-size: 14px; color: #8e8e93;">小於 30%</span>
            </div>
            <div class="form-row">
                <label style="font-size: 15px;">專案流入併入預算</label>
                <label class="switch">
                    <input type="checkbox" id="cfg-proj-in-flow">
                    <span class="slider"></span>
                </label>
            </div>
            <div class="form-row">
                <label style="font-size: 15px;">累積上期剩餘預算</label>
                <label class="switch">
                    <input type="checkbox" id="cfg-proj-rollover">
                    <span class="slider"></span>
                </label>
            </div>
            <div class="form-row">
                <label style="font-size: 15px;">每日預算</label>
                <label class="switch">
                    <input type="checkbox" id="cfg-proj-daily">
                    <span class="slider"></span>
                </label>
            </div>

            <div style="padding: 15px 0;">
                <textarea placeholder="備註" style="width: 100%; background: #2c2c3e; border: none; border-radius: 12px; color: white; padding: 12px; min-height: 80px; outline: none; resize: none; font-size: 14px;"></textarea>
            </div>
        </div>
    `;

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

/**
 * 第二層：依日期分組動態渲染交易明細列表 (同步套用該專案當前檢視期數的日期區間)
 */
function renderProjectTransactionsList() {
    const container = document.getElementById('proj-detail-transactions-container');
    if (!container) return;

    const records = JSON.parse(localStorage.getItem('koin_records') || '[]');
    const projectConfig = getProjectConfigByName(currentDetailProjectName);
    const rangeInfo = getProjectPeriodRange(projectConfig, currentDetailPeriodOffset);

    // 1. 先過濾出該專案在當前檢視期數內的紀錄
    let projRecords = getRecordsInProjectPeriod(records, currentDetailProjectName, rangeInfo);

    // 2. 如果使用者是從特定分類點進來，只篩選屬於該母分類的紀錄
    if (currentSelectedProjectCategory !== '全部') {
        projRecords = projRecords.filter(r => {
            const rawCat = r.category || '其他';
            let parentCat = rawCat;
            if (typeof categoryMetaMap !== 'undefined' && categoryMetaMap[rawCat]) {
                parentCat = categoryMetaMap[rawCat].parent || rawCat;
            }
            return parentCat === currentSelectedProjectCategory || rawCat === currentSelectedProjectCategory;
        });
    }

    if (projRecords.length === 0) {
        container.innerHTML = `<p style="color: #8e8e93; text-align: center; margin-top: 40px; font-size: 14px;">本期尚無交易明細</p>`;
        return;
    }

    // 依日期由新到舊排序
    projRecords.sort((a, b) => new Date(b.date.replace(/-/g, '/')) - new Date(a.date.replace(/-/g, '/')));

    const groupedRecords = {};
    projRecords.forEach(r => {
        const dateStr = r.date || '未知日期';
        if (!groupedRecords[dateStr]) {
            groupedRecords[dateStr] = { records: [], dailyTotal: 0 };
        }
        groupedRecords[dateStr].records.push(r);

        const amt = parseFloat(r.amount) || 0;
        if (r.type === '支出' || r.type === '應付款項') {
            groupedRecords[dateStr].dailyTotal -= amt;
        } else {
            groupedRecords[dateStr].dailyTotal += amt;
        }
    });

    let html = '';
    const weekDays = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

    Object.keys(groupedRecords).forEach(date => {
        const group = groupedRecords[date];
        const totalText = group.dailyTotal < 0 ? `-${Math.abs(group.dailyTotal).toLocaleString()}` : `+${group.dailyTotal.toLocaleString()}`;
        const totalColor = group.dailyTotal < 0 ? '#8e8e93' : '#4ade80';

        let dayOfWeekStr = '';
        const dateParts = date.replace(/-/g, '/').split('/');
        if (dateParts.length === 3) {
            const dObj = new Date(parseInt(dateParts[0], 10), parseInt(dateParts[1], 10) - 1, parseInt(dateParts[2], 10));
            if (!isNaN(dObj.getDay())) {
                dayOfWeekStr = ` (${weekDays[dObj.getDay()]})`;
            }
        }

        html += `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px 4px 6px 4px; color: #ffffff; font-size: 13px; font-weight: 700;">
                <span>${date}<span style="color: #8e8e93; font-weight: 500; font-size: 12px; margin-left: 4px;">${dayOfWeekStr}</span></span>
                <span style="color: ${totalColor};">${totalText}</span>
            </div>
            <div class="form-group" style="background: #1c1c28; border-radius: 16px; padding: 0 16px; margin-bottom: 15px;">
        `;

        group.records.forEach((r, idx) => {
            const isLast = (idx === group.records.length - 1);
            const isExpense = (r.type === '支出' || r.type === '應付款項');
            const amtColor = isExpense ? '#fb7185' : '#4ade80';

            const cleanCategory = String(r.category || '').trim();
            const meta = (typeof categoryMetaMap !== 'undefined' && categoryMetaMap[cleanCategory]) 
                ? categoryMetaMap[cleanCategory] 
                : { icon: 'tag', bgClass: isExpense ? 'i-shopping' : 'i-income-gold' };

            html += `
                <div class="form-row" style="display: flex; justify-content: space-between; align-items: center; padding: 14px 0; border-bottom: ${isLast ? 'none' : '1px solid rgba(255,255,255,0.05)'}; cursor: pointer;" onclick="openRecordSummary(${r.id})">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <div class="cate-icon-wrapper ${meta.bgClass}" style="width: 40px; height: 40px; margin: 0;">
                            <i data-lucide="${meta.icon}"></i>
                        </div>
                        <div>
                            <div style="font-size: 15px; font-weight: 600; color: #fff;">${r.category}</div>
                            <div style="font-size: 11px; color: #8e8e93;">${r.note || r.account || '錢包'}</div>
                        </div>
                    </div>
                    <span style="color: ${amtColor}; font-size: 16px; font-weight: 700;">
                        ${isExpense ? '' : '+'}$${parseFloat(r.amount).toLocaleString()}
                    </span>
                </div>
            `;
        });

        html += `</div>`;
    });

    container.innerHTML = html;
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

/**
 * 處理專案明細更多功能選單觸發動作
 */
function handleProjDetailMenuAction(action) {
    if (action === '沿用上期預算') {
        alert(`已成功為「${currentDetailProjectName}」沿用上期預算設定！`);
    } else if (action === '清除所有預算') {
        if (confirm(`確定要清除「${currentDetailProjectName}」的所有預算設定嗎？`)) {
            alert('已清除所有預算！');
            renderProjectDetailView();
        }
    } else if (action === '清除未分配預算') {
        alert('已成功清除未分配預算！');
        renderProjectDetailView();
    } else if (action === '清除這期所有預算') {
        alert('已清除本期所有預算！');
        renderProjectDetailView();
    } else if (action === '匯出專案') {
        alert(`「${currentDetailProjectName}」的專案報表已成功匯出至下載資料夾！`);
    }

    closeModal('proj-detail-more-modal');
}

/**
 * 執行刪除專案動作
 */
function deleteProjectAction() {
    if (currentDetailProjectName === '生活開銷') {
        alert('「生活開銷」為系統預設核心專案，無法刪除！');
        closeModal('proj-detail-more-modal');
        return;
    }

    if (confirm(`確定要刪除專案「${currentDetailProjectName}」嗎？刪除後無法復原。`)) {
        let projects = JSON.parse(localStorage.getItem('koin_projects') || '[]');
        projects = projects.filter(p => p.name !== currentDetailProjectName);
        localStorage.setItem('koin_projects', JSON.stringify(projects));

        closeModal('proj-detail-more-modal');

        if (typeof renderProjectsPage === 'function') renderProjectsPage();
        showPage('page-projects');
    }
}

/**
 * 打開「編輯專案」頁面 (反填專案設定)
 */
function openEditProjectPage() {
    const nameInput = document.getElementById('edit-proj-name');
    const noteInput = document.getElementById('edit-proj-note');
    const currencyEl = document.getElementById('edit-proj-currency');
    const typeEl = document.getElementById('edit-proj-type');
    const periodEl = document.getElementById('edit-proj-period');
    const dateEl = document.getElementById('edit-proj-date');
    const autoBudgetCk = document.getElementById('edit-proj-auto-budget');
    const showHomeCk = document.getElementById('edit-proj-show-home');
    const archiveCk = document.getElementById('edit-proj-is-archive');

    if (nameInput) nameInput.value = currentDetailProjectName;

    const targetProj = getProjectConfigByName(currentDetailProjectName);
    if (targetProj) {
        if (currencyEl) currencyEl.innerHTML = `${targetProj.currency || 'TWD'} <i data-lucide="chevron-right" class="s-icon"></i>`;
        if (typeEl) typeEl.innerHTML = `${targetProj.type || '重複循環'} <i data-lucide="chevron-right" class="s-icon"></i>`;
        if (periodEl) periodEl.innerHTML = `${targetProj.period || '每月'} <i data-lucide="chevron-right" class="s-icon"></i>`;
        if (dateEl) dateEl.innerHTML = `${targetProj.startDate || '第 1 天'} <i data-lucide="chevron-right" class="s-icon"></i>`;
        if (noteInput) noteInput.value = targetProj.note || '';
        if (autoBudgetCk) autoBudgetCk.checked = targetProj.autoBudget !== false;
        if (showHomeCk) showHomeCk.checked = targetProj.showHome !== false;
        if (archiveCk) archiveCk.checked = targetProj.isArchive === true;
    }

    showPage('page-edit-project');
}

/**
 * 關閉「編輯專案」頁面
 */
function closeEditProjectPage() {
    showPage('page-project-detail');
}

/**
 * 儲存編輯後的專案 (同步更新週期與起始日，即時重算日期區間)
 */
function saveEditedProject() {
    const newName = document.getElementById('edit-proj-name').value.trim();
    const newNote = document.getElementById('edit-proj-note').value.trim();
    const currencyEl = document.getElementById('edit-proj-currency');
    const typeEl = document.getElementById('edit-proj-type');
    const periodEl = document.getElementById('edit-proj-period');
    const dateEl = document.getElementById('edit-proj-date');

    const currency = currencyEl ? currencyEl.textContent.trim() : 'TWD';
    const type = typeEl ? typeEl.textContent.trim() : '重複循環';
    const period = periodEl ? periodEl.textContent.trim() : '每月';
    const startDate = dateEl ? dateEl.textContent.trim() : '第 1 天';

    const autoBudget = document.getElementById('edit-proj-auto-budget').checked;
    const showHome = document.getElementById('edit-proj-show-home').checked;
    const isArchive = document.getElementById('edit-proj-is-archive').checked;

    if (!newName) {
        alert("專案名稱不可為空！");
        return;
    }

    let projects = JSON.parse(localStorage.getItem('koin_projects') || '[]');
    const projIndex = projects.findIndex(p => p.name === currentDetailProjectName);

    if (projIndex !== -1) {
        projects[projIndex].name = newName;
        projects[projIndex].currency = currency;
        projects[projIndex].type = type;
        projects[projIndex].period = period;
        projects[projIndex].startDate = startDate;
        projects[projIndex].note = newNote;
        projects[projIndex].autoBudget = autoBudget;
        projects[projIndex].showHome = showHome;
        projects[projIndex].isArchive = isArchive;
    } else if (currentDetailProjectName === '生活開銷') {
        projects.push({
            id: Date.now(),
            name: newName,
            currency,
            type,
            period,
            startDate,
            note: newNote,
            autoBudget,
            showHome,
            isArchive,
            icon: 'piggy-bank'
        });
    }

    if (currentDetailProjectName !== newName) {
        let records = JSON.parse(localStorage.getItem('koin_records') || '[]');
        records.forEach(r => {
            if (r.project === currentDetailProjectName) {
                r.project = newName;
            }
        });
        localStorage.setItem('koin_records', JSON.stringify(records));
        currentDetailProjectName = newName;
    }

    localStorage.setItem('koin_projects', JSON.stringify(projects));

    if (typeof renderProjectsPage === 'function') renderProjectsPage();
    renderProjectDetailView();

    closeEditProjectPage();
}

// ==========================================
// 專案設定選取器與新增專案
// ==========================================

function selectProjCurrency(currency) {
    const el = document.getElementById('selected-proj-currency');
    const editEl = document.getElementById('edit-proj-currency');
    if (el) el.innerHTML = `${currency} <i data-lucide="chevron-right" class="s-icon"></i>`;
    if (editEl) editEl.innerHTML = `${currency} <i data-lucide="chevron-right" class="s-icon"></i>`;
    closeModal('proj-currency-modal');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function selectProjType(type) {
    const el = document.getElementById('selected-proj-type');
    const editEl = document.getElementById('edit-proj-type');
    if (el) el.innerHTML = `${type} <i data-lucide="chevron-right" class="s-icon"></i>`;
    if (editEl) editEl.innerHTML = `${type} <i data-lucide="chevron-right" class="s-icon"></i>`;
    closeModal('proj-type-modal');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function selectProjPeriod(period) {
    const el = document.getElementById('selected-proj-period');
    const editEl = document.getElementById('edit-proj-period');
    if (el) el.innerHTML = `${period} <i data-lucide="chevron-right" class="s-icon"></i>`;
    if (editEl) editEl.innerHTML = `${period} <i data-lucide="chevron-right" class="s-icon"></i>`;
    closeModal('proj-period-modal');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function openProjDatePicker() {
    const container = document.getElementById('proj-date-options');
    if (container) {
        container.innerHTML = '';
        for (let i = 1; i <= 30; i++) {
            container.insertAdjacentHTML('beforeend', `<div class="option-item" onclick="selectProjDate('第 ${i} 天')">第 ${i} 天</div>`);
        }
        container.insertAdjacentHTML('beforeend', `<div class="option-item" onclick="selectProjDate('月底')">月底</div>`);
    }
    openModal('proj-date-modal');
}

function selectProjDate(dateText) {
    const el = document.getElementById('selected-proj-date');
    const editEl = document.getElementById('edit-proj-date');
    if (el) el.innerHTML = `${dateText} <i data-lucide="chevron-right" class="s-icon"></i>`;
    if (editEl) editEl.innerHTML = `${dateText} <i data-lucide="chevron-right" class="s-icon"></i>`;
    closeModal('proj-date-modal');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function saveProject() {
    const name = document.getElementById('proj-name').value.trim();
    const note = document.getElementById('proj-note').value.trim();

    if (!name) return alert("請輸入專案名稱");

    const currencyEl = document.getElementById('selected-proj-currency');
    const typeEl = document.getElementById('selected-proj-type');
    const periodEl = document.getElementById('selected-proj-period');
    const startDateEl = document.getElementById('selected-proj-date');

    const currency = currencyEl ? currencyEl.textContent.trim() : 'TWD';
    const type = typeEl ? typeEl.textContent.trim() : '重複循環';
    const period = periodEl ? periodEl.textContent.trim() : '每月';
    const startDate = startDateEl ? startDateEl.textContent.trim() : '第 1 天';

    const autoBudget = document.getElementById('proj-auto-budget').checked;
    const showHome = document.getElementById('proj-show-home').checked;
    const isStat = document.getElementById('proj-is-stat').checked;

    const newProject = {
        id: Date.now(),
        name: name,
        currency: currency,
        type: type,
        period: period,
        startDate: startDate,
        autoBudget: autoBudget,
        showHome: showHome,
        isStat: isStat,
        note: note,
        icon: "piggy-bank",
        amount: 0 
    };

    const projects = JSON.parse(localStorage.getItem('koin_projects') || '[]');
    projects.push(newProject);
    localStorage.setItem('koin_projects', JSON.stringify(projects));

    if (typeof renderProjectsPage === 'function') renderProjectsPage();

    document.getElementById('proj-name').value = '';
    document.getElementById('proj-note').value = '';
    showPage('page-projects');
}
