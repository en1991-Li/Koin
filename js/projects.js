/**
 * 專案模組核心邏輯整合 - projects.js
 */

// 記錄目前正在檢視的專案名稱與期數偏移量 (0 = 當期, -1 = 上一期, +1 = 下一期)
let currentViewingProjectName = '生活開銷';
let projectDetailPeriodOffset = 0;

/**
 * 動態計算專案的起訖日期區間 (支援期數偏移量 offset，總覽頁與明細頁共用)
 * @param {Object} project 專案設定物件
 * @param {number} offset 期數偏移量 (預設 0 為當期)
 */
function getProjectCurrentDateRange(project, offset = 0) {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth(); // 0 ~ 11
    const curDay = now.getDate();

    const period = (project && project.period) ? project.period : '每月';
    const type = (project && project.type) ? project.type : '重複循環';
    const rawStart = (project && project.startDate) ? String(project.startDate).trim() : '第 1 天';

    let startDate, endDate;

    // 1. 若為「單一區間」且有指定完整日期 (YYYY/MM/DD)
    if (type === '單一區間' && rawStart.includes('/')) {
        const parts = rawStart.replace(/-/g, '/').split('/');
        if (parts.length === 3) {
            startDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
            if (project.endDate && String(project.endDate).includes('/')) {
                const eParts = String(project.endDate).replace(/-/g, '/').split('/');
                endDate = new Date(parseInt(eParts[0], 10), parseInt(eParts[1], 10) - 1, parseInt(eParts[2], 10));
            } else {
                endDate = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0);
            }
        }
    }

    // 2. 重複循環週期運算 (支援 offset 往前/往後推算期數)
    if (!startDate || !endDate) {
        if (period === '每 1 日') {
            startDate = new Date(curYear, curMonth, curDay + offset);
            endDate = new Date(curYear, curMonth, curDay + offset);
        } else if (period === '每 1 週') {
            const dayOfWeek = now.getDay(); // 0(日) ~ 6(六)
            const baseSunday = curDay - dayOfWeek + (offset * 7);
            startDate = new Date(curYear, curMonth, baseSunday);
            endDate = new Date(curYear, curMonth, baseSunday + 6);
        } else if (period === '每年') {
            startDate = new Date(curYear + offset, 0, 1);
            endDate = new Date(curYear + offset, 11, 31);
        } else {
            // 預設「每月」：解析起始日 (例如 "第 1 天" -> 1, "第 15 天" -> 15)
            const match = rawStart.match(/\d+/);
            const startDayNum = match ? parseInt(match[0], 10) : 1;

            if (startDayNum <= 1) {
                const targetMonth = curMonth + offset;
                startDate = new Date(curYear, targetMonth, 1);
                endDate = new Date(curYear, targetMonth + 1, 0);
            } else {
                // 自訂每月結算日 (例如每月 15 號起算)
                const baseMonthOffset = (curDay >= startDayNum) ? offset : (offset - 1);
                const sMonth = curMonth + baseMonthOffset;

                const maxStartMonthDays = new Date(curYear, sMonth + 1, 0).getDate();
                startDate = new Date(curYear, sMonth, Math.min(startDayNum, maxStartMonthDays));

                const maxEndMonthDays = new Date(curYear, sMonth + 2, 0).getDate();
                endDate = new Date(curYear, sMonth + 1, Math.min(startDayNum - 1, maxEndMonthDays));
            }
        }
    }

    // 補齊整天時間邊界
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
        shortRange: `${sYShort}/${sM}/${sD} - ${eYShort}/${eM}/${eD}`,
        fullRange: `${sYFull}/${sM}/${sD} － ${eYFull}/${eM}/${eD}`,
        startDate,
        endDate
    };
}


/**
 * 渲染「專案總覽」頁面
 */
function renderProjectsPage() {
    const container = document.getElementById('projects-list-container');
    if (!container) return;

    let savedProjects = JSON.parse(localStorage.getItem('koin_projects') || 'null');
    if (!savedProjects || savedProjects.length === 0) {
        savedProjects = [
            { id: 1, name: '生活開銷', currency: 'TWD', type: '重複循環', period: '每月', startDate: '第 1 天', isArchived: false },
            { id: 2, name: '投資理財', currency: 'TWD', type: '重複循環', period: '每月', startDate: '第 1 天', isArchived: false },
            { id: 3, name: '工作', currency: 'TWD', type: '重複循環', period: '每月', startDate: '第 1 天', isArchived: false },
            { id: 4, name: '玩樂', currency: 'TWD', type: '重複循環', period: '每月', startDate: '第 1 天', isArchived: false }
        ];
        localStorage.setItem('koin_projects', JSON.stringify(savedProjects));
    }

    const allRecords = JSON.parse(localStorage.getItem('koin_records') || '[]');
    const activeProjects = savedProjects.filter(p => !p.isArchived);
    const archivedProjects = savedProjects.filter(p => p.isArchived);

    let html = '';

    // 渲染單一專案群組卡片
    const buildProjectGroupHTML = (title, list) => {
        if (list.length === 0) return '';

        let groupHTML = `
            <div style="display:flex; justify-content:space-between; padding:15px 19px 10px 19px; color:#ffffff; font-size:14px; font-weight:700;">
                <span>－ ${title} (${list.length})</span>
            </div>
            <div class="form-group" style="background: #1c1c28; border-radius: 20px; padding: 0 16px; margin: 0 15px 15px 15px; border: 1px solid rgba(255,255,255,0.03);">
        `;

        list.forEach((proj, idx) => {
            const isLast = (idx === list.length - 1);
            const rangeInfo = getProjectCurrentDateRange(proj);

            // 精準篩選落在該專案「當期動態日期區間」內的交易紀錄
            let projOutTotal = 0;
            let projInTotal = 0;

            allRecords.forEach(r => {
                const rProj = (r.project || '生活開銷').trim();
                if (rProj !== proj.name || !r.date) return;

                const parts = r.date.replace(/-/g, '/').split('/');
                if (parts.length === 3) {
                    const rDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0);
                    if (rDate >= rangeInfo.startDate && rDate <= rangeInfo.endDate) {
                        const amt = parseFloat(r.amount) || 0;
                        if (r.type === '支出' || r.type === '應付款項') {
                            projOutTotal += amt;
                        } else if (r.type === '收入' || r.type === '應收款項') {
                            projInTotal += amt;
                        }
                    }
                }
            });

            // 顯示該專案當期支出總額 (若無支出則顯示 $0)
            const displayAmount = projOutTotal;
            const amountColor = displayAmount > 0 ? '#fb7185' : '#4ade80';

            groupHTML += `
                <div class="form-row" style="display: flex; justify-content: space-between; align-items: center; padding: 16px 0; border-bottom: ${isLast ? 'none' : '1px solid rgba(255,255,255,0.05)'}; cursor: pointer;" onclick="openProjectDetail('${proj.name.replace(/'/g, "\\'")}')">
                    <div style="display: flex; align-items: center; gap: 14px;">
                        <div style="background: #2c2c3e; width: 44px; height: 44px; border-radius: 50%; display: flex; align-items: center; justify-content: center;">
                            <i data-lucide="piggy-bank" style="width: 22px; height: 22px; color: #ffffff;"></i>
                        </div>
                        <div>
                            <div style="font-size: 16px; font-weight: 700; color: #ffffff;">${proj.name}</div>
                            <div style="font-size: 12px; color: #8e8e93; margin-top: 3px; font-weight: 600;">${rangeInfo.shortRange}</div>
                        </div>
                    </div>
                    <span style="font-size: 17px; font-weight: 700; color: ${amountColor};">$${displayAmount.toLocaleString()}</span>
                </div>
            `;
        });

        groupHTML += `</div>`;
        return groupHTML;
    };

    html += buildProjectGroupHTML('進行中', activeProjects);
    html += buildProjectGroupHTML('已封存', archivedProjects);

    container.innerHTML = html;
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

/**
 * 點擊專案總覽中的任一專案，進入「專案明細頁」並對齊當期區間
 */
function openProjectDetail(projectName) {
    currentViewingProjectName = projectName;
    projectDetailPeriodOffset = 0; // 進入時固定對齊總覽頁的「當期 (offset = 0)」

    // 重置明細頁視圖狀態 (回到主預算與分類總覽)
    const mainBudgetView = document.getElementById('proj-view-main-budget');
    const transView = document.getElementById('proj-view-transactions');
    const cfgView = document.getElementById('proj-view-budget-config');
    const subTabs = document.getElementById('proj-detail-sub-tabs');

    if (mainBudgetView) mainBudgetView.style.display = 'block';
    if (transView) transView.style.display = 'none';
    if (cfgView) cfgView.style.display = 'none';
    if (subTabs) subTabs.style.display = 'none';

    renderProjectDetailView();
    showPage('page-project-detail');
}

/**
 * 從「未分配/未設定預算項目」點擊進入第二層
 */
function enterCategorySubLevel(categoryName) {
    currentSelectedProjectCategory = categoryName;
    
    // 1. 將頂部 Header 標題從「生活開銷」改為「記帳主分類名稱」(例如：購物、飲食)
    const titleEl = document.getElementById('proj-detail-title');
    if (titleEl) {
        titleEl.innerText = categoryName;
    }

    // 2. 展開第二層次級頁籤並進入交易明細
    enterProjectSubLevel('transactions');
}

/**
 * 進入第二層：交易明細 / 預算設定畫面
 */
function enterProjectSubLevel(targetTab) {
    currentProjectViewLevel = targetTab;

    // 若不是從特定分類點進來，維持專案名稱；若是分類層級則維持分類名稱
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
    
    // 1. 恢復頂部 Header 標題為專案名稱 (如：生活開銷)
    const titleEl = document.getElementById('proj-detail-title');
    if (titleEl) {
        titleEl.innerText = currentDetailProjectName;
    }

    // 2. 隱藏第二層頁籤，顯示第一層主預算清單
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

function enterProjectSubLevelMain() {
    currentProjectViewLevel = 'main';
    currentSelectedProjectCategory = '全部';
    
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
 * 點擊專案明細頁頂部左右箭頭：切換上一期 / 下一期
 */
function changeProjectDetailMonth(direction) {
    const savedProjects = JSON.parse(localStorage.getItem('koin_projects') || '[]');
    const project = savedProjects.find(p => p.name === currentViewingProjectName);

    // 若專案為「單一區間」，不允許切換上下期
    if (project && project.type === '單一區間') {
        return;
    }

    projectDetailPeriodOffset += direction;
    renderProjectDetailView();
}

/**
 * 渲染「專案明細頁」所有數據 (日期區間、出帳/入帳/總計、預算卡片、分類列表與交易明細)
 */
function renderProjectDetailView() {
    const savedProjects = JSON.parse(localStorage.getItem('koin_projects') || '[]');
    const project = savedProjects.find(p => p.name === currentViewingProjectName) || {
        name: currentViewingProjectName,
        period: '每月',
        type: '重複循環',
        startDate: '第 1 天'
    };

    // 1. 取得與總覽頁完全同步的動態日期區間
    const rangeInfo = getProjectCurrentDateRange(project, projectDetailPeriodOffset);

    const titleEl = document.getElementById('proj-detail-title');
    const dateRangeEl = document.getElementById('proj-detail-date-range');
    const budgetNameEl = document.getElementById('proj-detail-budget-name');

    if (titleEl) titleEl.innerText = project.name;
    if (dateRangeEl) dateRangeEl.innerText = rangeInfo.fullRange;
    if (budgetNameEl) budgetNameEl.innerText = project.name;

    // 2. 精準過濾落在該區間內的此專案記帳紀錄
    const allRecords = JSON.parse(localStorage.getItem('koin_records') || '[]');
    const matchedRecords = allRecords.filter(r => {
        const rProj = (r.project || '生活開銷').trim();
        if (rProj !== project.name || !r.date) return false;

        const parts = r.date.replace(/-/g, '/').split('/');
        if (parts.length !== 3) return false;

        const rDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0);
        return rDate >= rangeInfo.startDate && rDate <= rangeInfo.endDate;
    });

    // 3. 計算出帳、入帳與淨總計
    let outTotal = 0, outCount = 0;
    let inTotal = 0, inCount = 0;
    const categoryGroupMap = {};

    matchedRecords.forEach(r => {
        const amt = parseFloat(r.amount) || 0;
        const type = r.type || '支出';

        if (type === '支出' || type === '應付款項') {
            outTotal += amt;
            outCount++;

            const catName = (r.category || '未分類').trim();
            if (!categoryGroupMap[catName]) {
                categoryGroupMap[catName] = { amount: 0, count: 0 };
            }
            categoryGroupMap[catName].amount += amt;
            categoryGroupMap[catName].count++;
        } else if (type === '收入' || type === '應收款項') {
            inTotal += amt;
            inCount++;
        }
    });

    const totalCount = outCount + inCount;
    const netTotal = inTotal - outTotal;

    // 更新頂部統計卡片數字
    const outCountEl = document.getElementById('proj-detail-out-count');
    const outTotalEl = document.getElementById('proj-detail-out-total');
    const inCountEl = document.getElementById('proj-detail-in-count');
    const inTotalEl = document.getElementById('proj-detail-in-total');
    const totalCountEl = document.getElementById('proj-detail-total-count');
    const netTotalEl = document.getElementById('proj-detail-net-total');
    const budgetCountEl = document.getElementById('proj-detail-budget-count');
    const budgetAmtEl = document.getElementById('proj-detail-budget-amount');

    if (outCountEl) outCountEl.innerText = outCount;
    if (outTotalEl) outTotalEl.innerText = `-$${outTotal.toLocaleString()}`;
    if (inCountEl) inCountEl.innerText = inCount;
    if (inTotalEl) inTotalEl.innerText = `+$${inTotal.toLocaleString()}`;
    if (totalCountEl) totalCountEl.innerText = totalCount;
    if (netTotalEl) {
        netTotalEl.innerText = `${netTotal < 0 ? '-' : '+'}$${Math.abs(netTotal).toLocaleString()}`;
    }
    if (budgetCountEl) budgetCountEl.innerText = outCount;
    if (budgetAmtEl) budgetAmtEl.innerText = `$${outTotal.toLocaleString()}`;

    // 4. 渲染下方「各分類支出統計卡片」
    const catContainer = document.getElementById('proj-detail-categories-container');
    if (catContainer) {
        const sortedCats = Object.entries(categoryGroupMap).sort((a, b) => b[1].amount - a[1].amount);
        if (sortedCats.length === 0) {
            catContainer.innerHTML = `<p style="color: #8e8e93; text-align: center; margin-top: 24px; font-size: 14px;">本期尚無分類支出紀錄</p>`;
        } else {
            catContainer.innerHTML = sortedCats.map(([catName, data]) => {
                const meta = (typeof categoryMetaMap !== 'undefined' && categoryMetaMap[catName])
                    ? categoryMetaMap[catName]
                    : { icon: 'tag', bgClass: 'i-shopping' };
                return `
                    <div class="form-group" style="background: #1c1c28; border-radius: 16px; padding: 12px 16px; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center;">
                        <div style="display: flex; align-items: center; gap: 12px;">
                            <div class="cate-icon-wrapper ${meta.bgClass}" style="width: 40px; height: 40px; margin: 0;">
                                <i data-lucide="${meta.icon}"></i>
                            </div>
                            <div>
                                <div style="font-size: 15px; font-weight: 600; color: #fff;">${catName}</div>
                                <div style="font-size: 11px; color: #8e8e93;">${data.count} 筆記錄</div>
                            </div>
                        </div>
                        <span style="color: #fb7185; font-size: 16px; font-weight: 700;">-$${data.amount.toLocaleString()}</span>
                    </div>
                `;
            }).join('');
        }
    }

    // 5. 同步渲染「交易明細分頁」列表 (點擊專案預算卡片進入時顯示)
    const transContainer = document.getElementById('proj-detail-transactions-container');
    if (transContainer) {
        if (matchedRecords.length === 0) {
            transContainer.innerHTML = `<p style="color: #8e8e93; text-align: center; margin-top: 30px; font-size: 14px;">本期尚無交易明細</p>`;
        } else {
            const sortedTrans = [...matchedRecords].sort((a, b) => new Date(b.date) - new Date(a.date));
            transContainer.innerHTML = sortedTrans.map(rec => {
                const cleanCat = String(rec.category || '').trim();
                const meta = (typeof categoryMetaMap !== 'undefined' && categoryMetaMap[cleanCat])
                    ? categoryMetaMap[cleanCat]
                    : { icon: 'tag', bgClass: 'i-shopping' };
                const isExpense = (rec.type === '支出' || rec.type === '應付款項');
                return `
                    <div class="form-group" style="padding: 0; margin-bottom: 10px; cursor: pointer;" onclick="openRecordSummary(${rec.id})">
                        <div class="form-row" style="background: #1c1c28; padding: 14px 16px; border-radius: 16px; border-bottom: none;">
                            <div style="display: flex; align-items: center; gap: 12px;">
                                <div class="cate-icon-wrapper ${meta.bgClass}" style="width: 42px; height: 42px; margin: 0;">
                                    <i data-lucide="${meta.icon}"></i>
                                </div>
                                <div>
                                    <div style="font-size: 15px; font-weight: 600; color: #fff;">${rec.category}</div>
                                    <div style="font-size: 11px; color: #8e8e93; margin-top: 2px;">${rec.date} ${rec.note ? '· ' + rec.note : ''}</div>
                                </div>
                            </div>
                            <span class="${isExpense ? 'text-red' : 'text-green'}" style="font-size: 16px; font-weight: 700;">
                                ${isExpense ? '-' : '+'}$${parseFloat(rec.amount).toLocaleString()}
                            </span>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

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
 * 第二層：依日期分組動態渲染交易明細列表
 */
function renderProjectTransactionsList() {
    const container = document.getElementById('proj-detail-transactions-container');
    if (!container) return;

    const records = JSON.parse(localStorage.getItem('koin_records') || '[]');
    
    // 1. 先過濾出該專案紀錄
    let projRecords = records.filter(r => (r.project || '生活開銷') === currentDetailProjectName);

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
        container.innerHTML = `<p style="color: #8e8e93; text-align: center; margin-top: 40px; font-size: 14px;">此分類尚無交易明細</p>`;
        return;
    }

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

        // 解析日期並計算星期幾
        let dayOfWeekStr = '';
        const dateParts = date.replace(/-/g, '/').split('/');
        if (dateParts.length === 3) {
            const dObj = new Date(parseInt(dateParts[0]), parseInt(dateParts[1]) - 1, parseInt(dateParts[2]));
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
            
            // 從全域 categoryMetaMap 取得專屬圖示與背景色彩 class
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
 * 打開「編輯專案」頁面
 */
function openEditProjectPage() {
    const nameInput = document.getElementById('edit-proj-name');
    const noteInput = document.getElementById('edit-proj-note');
    const autoBudgetCk = document.getElementById('edit-proj-auto-budget');
    const showHomeCk = document.getElementById('edit-proj-show-home');
    const archiveCk = document.getElementById('edit-proj-is-archive');

    if (nameInput) nameInput.value = currentDetailProjectName;

    const projects = JSON.parse(localStorage.getItem('koin_projects') || '[]');
    const targetProj = projects.find(p => p.name === currentDetailProjectName);

    if (targetProj) {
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
 * 儲存編輯後的專案
 */
function saveEditedProject() {
    const newName = document.getElementById('edit-proj-name').value.trim();
    const newNote = document.getElementById('edit-proj-note').value.trim();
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
        projects[projIndex].note = newNote;
        projects[projIndex].autoBudget = autoBudget;
        projects[projIndex].showHome = showHome;
        projects[projIndex].isArchive = isArchive;
    } else if (currentDetailProjectName === '生活開銷') {
        projects.push({
            id: Date.now(),
            name: newName,
            note: newNote,
            autoBudget,
            showHome,
            isArchive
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
