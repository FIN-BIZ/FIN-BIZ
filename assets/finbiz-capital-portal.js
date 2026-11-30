import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const config = window.FINBIZ_SUPABASE_CONFIG;
const authForm = document.getElementById('capitalAuthForm');
const authStatus = document.getElementById('capitalAuthStatus');
const authPanel = document.getElementById('capitalAuthPanel');
const dashboard = document.getElementById('capitalDashboard');
const applicationsList = document.getElementById('capitalApplicationsList');
const applicationCount = document.getElementById('capitalApplicationCount');
const newApplicationButton = document.getElementById('capitalNewApplication');
const sessionPanel = document.getElementById('capitalSession');
const sessionEmail = document.getElementById('capitalSessionEmail');
const signOutButton = document.getElementById('capitalSignOut');
const applicationForm = document.getElementById('capitalLeadForm');
const applicationFields = document.getElementById('capitalApplicationFields');
const applicationStatus = document.getElementById('capitalApplicationStatus');
const fileInputs = Array.from(document.querySelectorAll('[data-document-category]'));
const uploadCount = document.getElementById('capitalUploadCount');
const uploadSize = document.getElementById('capitalUploadSize');
const categoryFileLists = Array.from(document.querySelectorAll('[data-category-files]'));
const workflowLinks = Array.from(document.querySelectorAll('.capital-workflow-rail a[href^="#"]'));
const workflowSteps = Array.from(document.querySelectorAll('.capital-workspace-progress > li'));
const wizardPanels = Array.from(document.querySelectorAll('[data-wizard-panel]'));
const wizardBackButton = document.getElementById('capitalWizardBack');
const wizardNextButton = document.getElementById('capitalWizardNext');
const saveDraftButton = document.getElementById('capitalSaveDraft');
const submitApplicationButton = document.getElementById('capitalSubmitApplication');
const draftStatus = document.getElementById('capitalDraftStatus');
const reviewSummary = document.getElementById('capitalReviewSummary');
const MAX_FILE_COUNT = 30;
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_TOTAL_FILE_SIZE = 200 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'jpg', 'jpeg', 'png']);
const DOCUMENT_CATEGORIES = new Set(['legal', 'financial', 'operational', 'collateral']);
const FORM_TO_COLUMN = {
  businessType: 'business_type',
  loanProduct: 'funding_need',
  loanAmount: 'amount',
  loanPurpose: 'loan_purpose',
  loanTerm: 'loan_term',
  collateralStatus: 'collateral_status',
  company: 'company',
  taxCode: 'tax_code',
  industry: 'industry',
  foundedYear: 'founded_year',
  businessAddress: 'business_address',
  website: 'website',
  fullname: 'representative',
  phone: 'phone',
  note: 'note'
};
const MIME_TYPES = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png'
};

const setStatus = (element, message, isError = false) => {
  element.textContent = message;
  element.classList.toggle('form-status-error', isError);
};

const setWorkflowStep = (activeIndex) => {
  workflowSteps.forEach((step, index) => {
    step.classList.toggle('is-current', index === activeIndex);
    if (index === activeIndex) step.setAttribute('aria-current', 'step');
    else step.removeAttribute('aria-current');
  });
  workflowLinks.forEach((link, index) => {
    link.classList.toggle('is-current', index === activeIndex);
    if (index === activeIndex) link.setAttribute('aria-current', 'step');
    else link.removeAttribute('aria-current');
  });
};

let currentWizardStep = 0;
let savedDraftDocuments = [];
const setWizardStep = (activeIndex) => {
  if (!Number.isInteger(activeIndex) || activeIndex < 0 || activeIndex >= wizardPanels.length) return;
  currentWizardStep = activeIndex;
  wizardPanels.forEach((panel, index) => { panel.hidden = index !== activeIndex; });
  wizardBackButton.hidden = activeIndex === 0;
  wizardNextButton.hidden = activeIndex === wizardPanels.length - 1;
  submitApplicationButton.hidden = activeIndex !== wizardPanels.length - 1;
  const consent = applicationForm.elements.namedItem('consent');
  if (consent instanceof HTMLInputElement) consent.required = activeIndex === wizardPanels.length - 1;
  setWorkflowStep(activeIndex);
  if (activeIndex === wizardPanels.length - 1) updateReviewSummary();
};

const updateReviewSummary = () => {
  if (!(reviewSummary instanceof HTMLElement)) return;
  reviewSummary.replaceChildren();
  for (const [name, label] of [
    ['company', 'Doanh nghiệp'],
    ['taxCode', 'Mã số thuế'],
    ['businessType', 'Mô hình'],
    ['industry', 'Ngành nghề'],
    ['loanProduct', 'Nhu cầu vốn'],
    ['loanAmount', 'Số vốn dự kiến'],
    ['loanTerm', 'Thời hạn vay'],
    ['collateralStatus', 'Tài sản bảo đảm'],
    ['fullname', 'Người liên hệ'],
    ['phone', 'Số điện thoại'],
    ['businessAddress', 'Địa chỉ']
  ]) {
    const control = applicationForm.elements.namedItem(name);
    if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement)) continue;
    const item = document.createElement('div');
    const title = document.createElement('dt');
    const value = document.createElement('dd');
    title.textContent = label;
    value.textContent = control.value.trim() || 'Chưa điền';
    item.append(title, value);
    reviewSummary.append(item);
  }
  const savedCount = savedDraftDocuments.length;
  const selectedCount = fileInputs.reduce((total, input) => total + (input.files?.length || 0), 0);
  const documentItem = document.createElement('div');
  const documentLabel = document.createElement('dt');
  const documentValue = document.createElement('dd');
  documentLabel.textContent = 'Tài liệu';
  documentValue.textContent = `${savedCount + selectedCount} tệp · ${savedCount} đã lưu`;
  documentItem.append(documentLabel, documentValue);
  reviewSummary.append(documentItem);
};

workflowLinks.forEach((link, index) => {
  link.addEventListener('click', (event) => {
    event.preventDefault();
    setWizardStep(index);
    wizardPanels[index]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
});

const readableError = (error) => {
  const originalMessage = String(error?.message || error?.msg || '');
  const message = originalMessage.toLowerCase();
  const code = String(error?.error_code || error?.code || '').toLowerCase();
  const status = Number(error?.status);
  const serverDetails = [
    code ? `mã ${code}` : '',
    Number.isFinite(status) && status > 0 ? `HTTP ${status}` : '',
    originalMessage && originalMessage.toLowerCase() !== code ? originalMessage : ''
  ].filter(Boolean).join(' · ');

  if (message.includes('unsupported provider') || message.includes('provider is not enabled')) {
    return 'Google chưa được bật trong Supabase. Mở Dashboard dự án → Authentication → Sign In / Providers → Google, bật provider và lưu. Sau đó cấu hình Google Client ID/Secret cùng callback theo hướng dẫn; website không thể tự bật provider trong Dashboard.';
  }

  // Kiểm tra rate limit trước lỗi gửi email tổng quát.
  if (
    status === 429
    || message.includes('rate limit')
    || message.includes('too many requests')
    || message.includes('only request this after')
  ) {
    return 'Yêu cầu đăng nhập đang bị giới hạn. Đợi một lúc rồi thử lại; nếu vẫn lỗi, kiểm tra Authentication → Logs trong Supabase.';
  }

  return `Không thể hoàn tất yêu cầu${serverDetails ? ` (${serverDetails})` : ''}. Kiểm tra kết nối và Authentication → Logs trong Supabase.`;
};

if (!(authForm instanceof HTMLFormElement)
  || !(authStatus instanceof HTMLElement)
  || !(authPanel instanceof HTMLElement)
  || !(dashboard instanceof HTMLElement)
  || !(applicationsList instanceof HTMLElement)
  || !(applicationCount instanceof HTMLElement)
  || !(newApplicationButton instanceof HTMLButtonElement)
  || !(sessionPanel instanceof HTMLElement)
  || !(sessionEmail instanceof HTMLElement)
  || !(signOutButton instanceof HTMLButtonElement)
  || !(wizardBackButton instanceof HTMLButtonElement)
  || !(wizardNextButton instanceof HTMLButtonElement)
  || !(saveDraftButton instanceof HTMLButtonElement)
  || !(submitApplicationButton instanceof HTMLButtonElement)
  || !(draftStatus instanceof HTMLElement)
  || !(reviewSummary instanceof HTMLElement)
  || !(applicationForm instanceof HTMLFormElement)
  || !(applicationFields instanceof HTMLFieldSetElement)
  || !(applicationStatus instanceof HTMLElement)
  || !fileInputs.length
  || fileInputs.some((input) => !(input instanceof HTMLInputElement))
  || !(uploadCount instanceof HTMLElement)
  || !(uploadSize instanceof HTMLElement)
  || categoryFileLists.length !== DOCUMENT_CATEGORIES.size
  || workflowLinks.length !== 4
  || wizardPanels.length !== 4
  || workflowSteps.length !== 4) {
  throw new Error('Thiếu thành phần cần thiết trên trang Kết nối vốn.');
}

setWizardStep(0);

if (!config?.url || !config?.anonKey) {
  setStatus(authStatus, 'Cổng tải hồ sơ đang chờ cấu hình Supabase. Vui lòng liên hệ FINBIZ qua số 0358 608 830 trong thời gian thiết lập.', true);
  authForm.addEventListener('submit', (event) => {
    event.preventDefault();
    setStatus(authStatus, 'Cổng tải hồ sơ chưa được cấu hình. Vui lòng liên hệ FINBIZ qua số 0358 608 830.', true);
  });
} else {
  let supabase;
  try {
    const projectUrl = new URL(config.url);
    if (projectUrl.protocol !== 'https:') throw new Error('URL dự án Supabase phải sử dụng HTTPS.');
    supabase = createClient(projectUrl.origin, config.anonKey, {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
    });
  } catch (error) {
    setStatus(authStatus, `Cấu hình Supabase không hợp lệ: ${readableError(error)}`, true);
  }

  if (!supabase) {
    authForm.addEventListener('submit', (event) => {
      event.preventDefault();
      setStatus(authStatus, 'Cổng tải hồ sơ chưa được cấu hình. Vui lòng liên hệ FINBIZ qua số 0358 608 830.', true);
    });
  }

  if (supabase) {
    setStatus(authStatus, 'Đang kết nối hệ thống lưu trữ bảo mật...');
    let dashboardRequest = 0;
    const formatDate = (value) => new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(value));
    const formatSize = (value) => value < 1024 * 1024
      ? `${Math.max(1, Math.round(value / 1024))} KB`
      : `${(value / (1024 * 1024)).toFixed(2)} MB`;
    const statusDetails = {
      draft: { label: 'Bản nháp', detail: 'Bạn có thể tiếp tục hoàn thiện hồ sơ bất cứ lúc nào.', step: 0 },
      received: { label: 'Đã tiếp nhận', detail: 'FINBIZ đã nhận thông tin và tài liệu của bạn.', step: 0 },
      reviewing: { label: 'Đang rà soát', detail: 'Hồ sơ đang được FINBIZ xem xét.', step: 1 },
      contacted: { label: 'Đã liên hệ', detail: 'FINBIZ đã cập nhật trao đổi với doanh nghiệp.', step: 2 },
      closed: { label: 'Đã kết thúc', detail: 'FINBIZ đã kết thúc xử lý hồ sơ này.', step: 2 }
    };
    const categoryNames = {
      legal: 'Pháp lý',
      financial: 'Tài chính',
      operational: 'Hoạt động',
      collateral: 'Tài sản bảo đảm',
      other: 'Khác'
    };
    const appendText = (parent, tag, className, text) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      element.textContent = text;
      parent.append(element);
      return element;
    };
    let activeDraftId = null;
    let draftSavePromise = null;
    let lastSavedSnapshot = '';
    let autosaveTimer;
    const formPayload = () => {
      const data = new FormData(applicationForm);
      return Object.fromEntries(Object.entries(FORM_TO_COLUMN).map(([fieldName, columnName]) => {
        const value = String(data.get(fieldName) || '').trim();
        return [columnName, fieldName === 'foundedYear' ? (value ? Number(value) : null) : value];
      }));
    };
    const formSnapshot = () => JSON.stringify(formPayload());
    const setDraftStatus = (message, isError = false) => setStatus(draftStatus, message, isError);
    const removeSelectedFile = (input, file) => {
      const transfer = new DataTransfer();
      Array.from(input.files || []).forEach((selectedFile) => {
        if (selectedFile !== file) transfer.items.add(selectedFile);
      });
      input.files = transfer.files;
    };
    const uploadSelectedDocuments = async (applicationId, user) => {
      const categorizedFiles = fileInputs.flatMap((input) => {
        const category = input.dataset.documentCategory;
        if (!category || !DOCUMENT_CATEGORIES.has(category)) return [];
        return Array.from(input.files || []).map((file) => ({ file, category, input }));
      });
      const files = categorizedFiles.map(({ file }) => file);
      if (savedDraftDocuments.length + files.length > MAX_FILE_COUNT) {
        throw new Error(`Tổng số tệp vượt quá ${MAX_FILE_COUNT}.`);
      }
      if (savedDraftDocuments.reduce((sum, item) => sum + Number(item.file_size || 0), 0)
        + files.reduce((sum, file) => sum + file.size, 0) > MAX_TOTAL_FILE_SIZE) {
        throw new Error('Tổng dung lượng tài liệu vượt quá 200 MB.');
      }
      const invalidFile = files.find((file) => {
        const extension = file.name.split('.').pop()?.toLowerCase();
        return !extension || !ALLOWED_EXTENSIONS.has(extension) || file.size === 0 || file.size > MAX_FILE_SIZE;
      });
      if (invalidFile) {
        throw new Error(`Tệp "${invalidFile.name}" không đúng định dạng hoặc vượt quá 20 MB.`);
      }

      for (const { file, category, input } of categorizedFiles) {
        const extension = file.name.split('.').pop().toLowerCase();
        const filePath = `${user.id}/${applicationId}/${category}/${crypto.randomUUID()}.${extension}`;
        setDraftStatus(`Đang lưu tài liệu (${savedDraftDocuments.length + 1}/${savedDraftDocuments.length + categorizedFiles.length}): ${file.name}`);
        const { error: uploadError } = await supabase.storage
          .from('capital-documents')
          .upload(filePath, file, { contentType: file.type || MIME_TYPES[extension], upsert: false });
        if (uploadError) throw uploadError;
        const { data: document, error: metadataError } = await supabase.from('capital_documents').insert({
          application_id: applicationId,
          owner_id: user.id,
          document_type: category,
          file_path: filePath,
          file_name: file.name,
          mime_type: file.type || MIME_TYPES[extension],
          file_size: file.size
        }).select('application_id, document_type, file_name, file_size, created_at').single();
        if (metadataError) {
          const { error: cleanupError } = await supabase.storage.from('capital-documents').remove([filePath]);
          if (cleanupError) console.error('Không thể dọn tệp tải lên chưa có metadata:', cleanupError);
          throw metadataError;
        }
        savedDraftDocuments.push(document);
        removeSelectedFile(input, file);
        renderSelectedFiles();
      }
    };
    const saveDraft = async (uploadFiles = false) => {
      if (draftSavePromise) {
        await draftSavePromise;
        if (formSnapshot() !== lastSavedSnapshot || (uploadFiles && fileInputs.some((input) => input.files?.length))) {
          return saveDraft(uploadFiles);
        }
        return activeDraftId;
      }
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const user = sessionData.session?.user;
      if (!user) throw new Error('Vui lòng đăng nhập để lưu bản nháp.');
      const payload = formPayload();
      const hasText = Array.from(applicationForm.elements).some((control) =>
        control instanceof HTMLInputElement && control.type !== 'file' && control.type !== 'checkbox' && control.value.trim()
      );
      const hasSelectedFiles = fileInputs.some((input) => Boolean(input.files?.length));
      if (!activeDraftId && !hasText && !hasSelectedFiles) {
        setDraftStatus('Điền một vài thông tin hoặc chọn tài liệu trước khi lưu nháp.');
        return null;
      }

      const snapshot = JSON.stringify(payload);
      const operation = (async () => {
        const draftData = {
          ...payload,
          owner_id: user.id,
          status: 'draft',
          draft_step: currentWizardStep,
          updated_at: new Date().toISOString()
        };
        if (activeDraftId) {
          const { data, error } = await supabase.from('capital_applications')
            .update(draftData)
            .eq('id', activeDraftId)
            .eq('owner_id', user.id)
            .eq('status', 'draft')
            .select('id')
            .maybeSingle();
          if (error) throw error;
          if (!data) throw new Error('Bản nháp không còn khả dụng. Tải lại danh sách hồ sơ để tiếp tục.');
        } else {
          const { data, error } = await supabase.from('capital_applications')
            .insert(draftData)
            .select('id')
            .single();
          if (error) throw error;
          activeDraftId = data.id;
        }
        if (uploadFiles) await uploadSelectedDocuments(activeDraftId, user);
        lastSavedSnapshot = snapshot;
        const pendingFiles = fileInputs.reduce((total, input) => total + (input.files?.length || 0), 0);
        const pendingNote = pendingFiles ? ` Còn ${pendingFiles} tệp đang chọn; nhấn “Lưu bản nháp” để tải chúng lên.` : '';
        setDraftStatus(`Bản nháp đã lưu lúc ${new Intl.DateTimeFormat('vi-VN', { timeStyle: 'short' }).format(new Date())}.${pendingNote}`);
        return activeDraftId;
      })();
      draftSavePromise = operation;
      try {
        return await operation;
      } finally {
        draftSavePromise = null;
      }
    };
    const buildPreliminaryAssessment = (application, documents) => {
      const categories = new Set(documents.map((document) => document.document_type));
      let score = 45;
      score += application.industry ? 5 : 0;
      score += application.founded_year && new Date().getFullYear() - Number(application.founded_year) >= 2 ? 8 : 3;
      score += application.collateral_status === 'Có tài sản bảo đảm' ? 10 : 4;
      score += categories.has('legal') ? 10 : 0;
      score += categories.has('financial') ? 12 : 0;
      score += categories.has('operational') ? 8 : 0;
      score += categories.has('collateral') ? 7 : 0;
      score = Math.min(100, score);
      const riskLevel = score >= 75 ? 'Thấp' : score >= 55 ? 'Trung bình' : 'Cần bổ sung';
      const approvalProbability = Math.min(92, Math.max(35, score - 4));
      const missing = ['legal', 'financial', 'operational'].filter((category) => !categories.has(category));
      const summary = missing.length
        ? `Hồ sơ mới đạt ${score}/100. Cần bổ sung nhóm ${missing.map((category) => categoryNames[category]).join(', ')} để thẩm định đầy đủ.`
        : `Hồ sơ đạt ${score}/100. Đầy đủ ba nhóm hồ sơ nền tảng; có thể chuyển sang bước thẩm định chuyên sâu.`;
      return { score, riskLevel, approvalProbability, summary };
    };
    const renderAssessment = (card, application, documents) => {
      const assessment = buildPreliminaryAssessment(application, documents);
      const panel = document.createElement('section');
      panel.className = 'capital-ai-assessment';
      appendText(panel, 'p', 'capital-card-kicker', 'FINBIZ AI CREDIT PREVIEW');
      appendText(panel, 'h5', '', 'Báo cáo thẩm định sơ bộ');

      const metrics = document.createElement('div');
      metrics.className = 'capital-ai-metrics';
      for (const [label, value, suffix] of [
        ['Điểm tín dụng', String(assessment.score), '/100'],
        ['Mức rủi ro', assessment.riskLevel, ''],
        ['Xác suất tiếp cận', String(assessment.approvalProbability), '%']
      ]) {
        const metric = document.createElement('div');
        appendText(metric, 'span', '', label);
        appendText(metric, 'strong', '', `${value}${suffix}`);
        metrics.append(metric);
      }
      panel.append(metrics);
      appendText(panel, 'p', 'capital-ai-summary', assessment.summary);

      const routes = document.createElement('div');
      routes.className = 'capital-ai-routes';
      const operationalBoost = documents.some((document) => document.document_type === 'operational') ? 5 : 0;
      const routeItems = [
        ['Ngân hàng doanh nghiệp', Math.min(94, assessment.score + 7)],
        ['Factoring / Khoản phải thu', Math.min(92, assessment.score + operationalBoost)],
        ['Quỹ / P2P SME', Math.min(88, assessment.score)]
      ];
      for (const [label, probability] of routeItems) {
        const route = document.createElement('div');
        appendText(route, 'span', '', label);
        appendText(route, 'strong', '', `${probability}%`);
        routes.append(route);
      }
      panel.append(routes);

      const sources = document.createElement('p');
      sources.className = 'capital-ai-disclaimer';
      sources.textContent = 'Kết quả hiện là điểm sơ bộ dựa trên độ đầy đủ hồ sơ và dữ liệu doanh nghiệp, chưa phải kết quả cho vay hoặc phê duyệt chính thức.';
      panel.append(sources);
      card.append(panel);
    };
    const renderApplications = (applications, documents) => {
      applicationsList.replaceChildren();
      applicationCount.textContent = `${applications.length} hồ sơ`;
      for (const application of applications) {
        const appDocuments = documents.filter((document) => document.application_id === application.id);
        const status = statusDetails[application.status];
        if (!status) throw new Error(`Trạng thái hồ sơ không được hỗ trợ: ${application.status}`);
        const card = document.createElement('article');
        card.className = 'capital-application-card';

        const header = document.createElement('div');
        header.className = 'capital-application-card-head';
        const identity = document.createElement('div');
        appendText(identity, 'h4', '', application.company || 'Bản nháp chưa đặt tên');
        appendText(identity, 'p', 'capital-application-card-meta', `Mã hồ sơ ${application.id} · ${application.status === 'draft' ? 'Lưu gần nhất' : 'Gửi'} ${formatDate(application.updated_at || application.created_at)}`);
        const badge = appendText(header, 'span', 'capital-status-badge', status.label);
        if (application.status === 'closed') badge.classList.add('is-neutral');
        header.prepend(identity);
        card.append(header);
        appendText(card, 'p', 'capital-application-status-copy', status.detail);

        const facts = document.createElement('dl');
        facts.className = 'capital-application-facts';
        const factItems = [
          ['Nhu cầu vốn', application.funding_need],
          ['Số vốn dự kiến', application.amount],
          ['Mô hình', application.business_type],
          ['Giấy tờ đã nộp', `${appDocuments.length} tệp`]
        ];
        for (const [label, value] of factItems) {
          const fact = document.createElement('div');
          appendText(fact, 'dt', '', label);
          appendText(fact, 'dd', '', value || 'Chưa điền');
          facts.append(fact);
        }
        card.append(facts);
        if (application.status === 'draft') {
          const resumeButton = appendText(card, 'button', 'capital-draft-resume', 'Tiếp tục hoàn thiện bản nháp');
          resumeButton.type = 'button';
          resumeButton.addEventListener('click', () => resumeDraft(application, appDocuments));
        } else {
          renderAssessment(card, application, appDocuments);
        }

        if (application.status !== 'draft') {
          const progress = document.createElement('ol');
          progress.className = 'capital-application-progress';
          const progressSteps = ['Đã gửi', 'FINBIZ rà soát', 'Trao đổi cùng doanh nghiệp'];
          progressSteps.forEach((label, index) => {
            const item = document.createElement('li');
            if (index < status.step) item.classList.add('is-complete');
            if (index === status.step) item.classList.add('is-current');
            appendText(item, 'span', 'capital-progress-marker', index < status.step ? '✓' : String(index + 1));
            appendText(item, 'span', 'capital-progress-label', label);
            progress.append(item);
          });
          card.append(progress);
        }

        const history = document.createElement('details');
        history.className = 'capital-document-history';
        const summary = document.createElement('summary');
        summary.textContent = `Giấy tờ đã nộp (${appDocuments.length})`;
        history.append(summary);
        if (appDocuments.length) {
          const list = document.createElement('ul');
          for (const document of appDocuments) {
            const item = document.createElement('li');
            appendText(item, 'span', '', `${categoryNames[document.document_type] || 'Hồ sơ'} · ${document.file_name}`);
            appendText(item, 'span', '', formatDate(document.created_at));
            list.append(item);
          }
          history.append(list);
        } else {
          appendText(history, 'p', 'capital-dashboard-status', 'Chưa có giấy tờ được ghi nhận.');
        }
        card.append(history);
        if (application.status === 'draft') {
          applicationsList.append(card);
          continue;
        }

        const supplementForm = document.createElement('form');
        supplementForm.className = 'capital-supplement';
        supplementForm.dataset.applicationId = application.id;
        const categoryLabel = document.createElement('label');
        categoryLabel.textContent = 'Nhóm giấy tờ';
        const categoryInput = document.createElement('select');
        categoryInput.name = 'category';
        categoryInput.required = true;
        for (const [value, label] of Object.entries(categoryNames).filter(([value]) => value !== 'other')) {
          const option = document.createElement('option');
          option.value = value;
          option.textContent = label;
          categoryInput.append(option);
        }
        categoryLabel.append(categoryInput);
        const filesLabel = document.createElement('label');
        filesLabel.textContent = 'Chọn giấy tờ bổ sung';
        const filesInput = document.createElement('input');
        filesInput.name = 'files';
        filesInput.type = 'file';
        filesInput.accept = '.pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png';
        filesInput.multiple = true;
        filesInput.required = true;
        filesLabel.append(filesInput);
        const submit = document.createElement('button');
        submit.type = 'submit';
        submit.textContent = 'Bổ sung giấy tờ';
        supplementForm.append(categoryLabel, filesLabel, submit);
        card.append(supplementForm);
        const supplementStatus = document.createElement('p');
        supplementStatus.className = 'capital-dashboard-status';
        supplementStatus.setAttribute('role', 'status');
        supplementStatus.setAttribute('aria-live', 'polite');
        card.append(supplementStatus);
        applicationsList.append(card);
      }
    };
    const resumeDraft = (application, documents) => {
      applicationForm.reset();
      activeDraftId = application.id;
      savedDraftDocuments = documents;
      for (const [fieldName, columnName] of Object.entries(FORM_TO_COLUMN)) {
        const control = applicationForm.elements.namedItem(fieldName);
        if (control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement) {
          control.value = application[columnName] == null ? '' : String(application[columnName]);
        }
      }
      lastSavedSnapshot = formSnapshot();
      setWizardStep(Math.min(3, Math.max(0, Number(application.draft_step) || 0)));
      renderSelectedFiles();
      setDraftStatus(`Đang tiếp tục bản nháp · lưu lần cuối ${formatDate(application.updated_at || application.created_at)}.`);
      dashboard.hidden = true;
      applicationForm.hidden = false;
      applicationForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const refreshDashboard = async (user) => {
      const request = ++dashboardRequest;
      setStatus(authStatus, 'Đang tải hồ sơ của bạn...');
      const { data: applications, error: applicationsError } = await supabase
        .from('capital_applications')
        .select('id, owner_id, company, business_type, funding_need, amount, status, created_at, updated_at, draft_step, tax_code, industry, founded_year, business_address, website, loan_purpose, loan_term, collateral_status, representative, phone, note')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false });
      if (applicationsError) throw applicationsError;
      if (request !== dashboardRequest) return;
      if (!applications.length) {
        dashboard.hidden = true;
        applicationForm.hidden = false;
        applicationsList.replaceChildren();
        applicationCount.textContent = '';
        setStatus(authStatus, '');
        return;
      }
      const { data: documents, error: documentsError } = await supabase
        .from('capital_documents')
        .select('application_id, document_type, file_name, file_size, created_at')
        .in('application_id', applications.map((application) => application.id))
        .order('created_at', { ascending: false });
      if (documentsError) throw documentsError;
      if (request !== dashboardRequest) return;
      renderApplications(applications, documents);
      dashboard.hidden = false;
      applicationForm.hidden = true;
      setStatus(authStatus, '');
    };
    newApplicationButton.addEventListener('click', () => {
      activeDraftId = null;
      savedDraftDocuments = [];
      lastSavedSnapshot = '';
      applicationForm.reset();
      renderSelectedFiles();
      setWizardStep(0);
      setDraftStatus('Bản nháp được lưu an toàn trong tài khoản của bạn.');
      dashboard.hidden = true;
      applicationForm.hidden = false;
      applicationForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    const setSession = (user) => {
      authForm.hidden = Boolean(user);
      sessionPanel.hidden = !user;
      applicationFields.disabled = !user;
      if (user) {
        sessionEmail.textContent = user.email || user.phone || 'Đã xác thực';
        dashboard.hidden = true;
        applicationForm.hidden = true;
        refreshDashboard(user).catch((error) => {
          console.error('Không thể tải hồ sơ FINBIZ:', error);
          dashboard.hidden = true;
          applicationForm.hidden = false;
          setStatus(authStatus, `Không thể tải hồ sơ: ${readableError(error)}`, true);
        });
      } else {
        dashboardRequest += 1;
        window.clearTimeout(autosaveTimer);
        dashboard.hidden = true;
        applicationForm.hidden = false;
        applicationsList.replaceChildren();
        sessionEmail.textContent = '';
        activeDraftId = null;
        savedDraftDocuments = [];
        lastSavedSnapshot = '';
        applicationForm.reset();
        renderSelectedFiles();
        setWizardStep(0);
        setStatus(authStatus, 'Đăng nhập bằng Google để mở hồ sơ bảo mật.');
      }
    };

    authForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = authForm.querySelector('button[type="submit"]');
      if (!(button instanceof HTMLButtonElement)) throw new Error('Thiếu nút đăng nhập Google.');

      button.disabled = true;
      setStatus(authStatus, 'Đang chuyển đến Google để xác thực...');
      try {
        const redirectTo = new URL(window.location.pathname, window.location.origin).toString();
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo }
        });
        if (error) throw error;
      } catch (error) {
        console.error('Không thể bắt đầu đăng nhập Google FINBIZ:', error);
        setStatus(authStatus, readableError(error), true);
        button.disabled = false;
      }
    });

    signOutButton.addEventListener('click', async () => {
      signOutButton.disabled = true;
      const { error } = await supabase.auth.signOut();
      signOutButton.disabled = false;
      if (error) {
        console.error('Không thể đăng xuất khỏi cổng hồ sơ FINBIZ:', error);
        setStatus(authStatus, `Không thể đăng xuất: ${readableError(error)}`, true);
      } else {
        setStatus(authStatus, 'Đã đăng xuất khỏi cổng hồ sơ.');
      }
    });

    supabase.auth.onAuthStateChange((_event, session) => setSession(session?.user || null));
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error('Không thể khôi phục phiên đăng nhập FINBIZ:', error);
        setStatus(authStatus, `Không thể khôi phục phiên đăng nhập: ${readableError(error)}`, true);
        return;
      }
      setSession(data.session?.user || null);
    });

    const renderSelectedFiles = () => {
      const selectedFiles = [];
      for (const input of fileInputs) {
        const category = input.dataset.documentCategory;
        if (!category || !DOCUMENT_CATEGORIES.has(category)) continue;
        const categoryList = categoryFileLists.find((list) => list.dataset.categoryFiles === category);
        if (!(categoryList instanceof HTMLElement)) throw new Error(`Thiếu danh sách tệp cho nhóm ${category}.`);
        categoryList.replaceChildren();
        savedDraftDocuments
          .filter((document) => document.document_type === category)
          .forEach((document) => {
            const item = document.createElement('li');
            item.className = 'is-saved-file';
            const name = document.createElement('span');
            name.textContent = document.file_name;
            item.append(name);
            categoryList.append(item);
          });
        Array.from(input.files || []).forEach((file, index) => {
          selectedFiles.push(file);
          const categoryItem = document.createElement('li');
          const fileName = document.createElement('span');
          const removeButton = document.createElement('button');
          fileName.textContent = file.name;
          removeButton.type = 'button';
          removeButton.className = 'capital-remove-file';
          removeButton.textContent = 'Xóa';
          removeButton.setAttribute('aria-label', `Xóa tệp ${file.name}`);
          removeButton.addEventListener('click', () => {
            const transfer = new DataTransfer();
            Array.from(input.files || []).forEach((selectedFile, selectedIndex) => {
              if (selectedIndex !== index) transfer.items.add(selectedFile);
            });
            input.files = transfer.files;
            renderSelectedFiles();
          });
          categoryItem.append(fileName, removeButton);
          categoryList.append(categoryItem);

        });
      }
      const savedCount = savedDraftDocuments.length;
      const totalSize = savedDraftDocuments.reduce((total, file) => total + Number(file.file_size || 0), 0)
        + selectedFiles.reduce((total, file) => total + file.size, 0);
      uploadCount.textContent = `${savedCount + selectedFiles.length}/${MAX_FILE_COUNT} tệp · ${savedCount} đã lưu`;
      uploadSize.textContent = `${(totalSize / (1024 * 1024)).toFixed(2)} MB / 200 MB`;
    };
    const validateWizardPanel = (panel) => {
      for (const control of panel.querySelectorAll('input, select, textarea')) {
        if (control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement) {
          if (!control.checkValidity()) {
            control.reportValidity();
            return false;
          }
        }
      }
      return true;
    };
    wizardNextButton.addEventListener('click', () => {
      if (!validateWizardPanel(wizardPanels[currentWizardStep])) return;
      setWizardStep(currentWizardStep + 1);
      wizardPanels[currentWizardStep].scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (activeDraftId) {
        saveDraft(false).catch((error) => {
          console.error('Không thể lưu tiến độ bản nháp FINBIZ:', error);
          setDraftStatus(`Không thể lưu tiến độ: ${readableError(error)}`, true);
        });
      }
    });
    wizardBackButton.addEventListener('click', () => {
      setWizardStep(currentWizardStep - 1);
      wizardPanels[currentWizardStep].scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (activeDraftId) {
        saveDraft(false).catch((error) => {
          console.error('Không thể lưu tiến độ bản nháp FINBIZ:', error);
          setDraftStatus(`Không thể lưu tiến độ: ${readableError(error)}`, true);
        });
      }
    });
    saveDraftButton.addEventListener('click', async () => {
      saveDraftButton.disabled = true;
      try {
        await saveDraft(true);
      } catch (error) {
        console.error('Không thể lưu bản nháp hồ sơ FINBIZ:', error);
        setDraftStatus(`Không thể lưu bản nháp: ${readableError(error)}`, true);
      } finally {
        saveDraftButton.disabled = false;
      }
    });
    const scheduleDraftAutosave = () => {
      updateReviewSummary();
      if (applicationFields.disabled) return;
      setDraftStatus('Có thay đổi chưa lưu. Đang tự động lưu...');
      window.clearTimeout(autosaveTimer);
      autosaveTimer = window.setTimeout(async () => {
        try {
          await saveDraft(false);
        } catch (error) {
          console.error('Không thể tự động lưu bản nháp FINBIZ:', error);
          setDraftStatus(`Không thể tự động lưu: ${readableError(error)}. Nhấn “Lưu bản nháp” để thử lại.`, true);
        }
      }, 1200);
    };
    applicationForm.addEventListener('input', scheduleDraftAutosave);
    applicationForm.addEventListener('change', scheduleDraftAutosave);
    fileInputs.forEach((input) => {
      input.addEventListener('change', renderSelectedFiles);
      const dropzone = input.closest('.capital-dropzone');
      if (!(dropzone instanceof HTMLElement)) throw new Error('Thiếu vùng tải tệp cho hồ sơ.');
      dropzone.addEventListener('dragover', (event) => {
        event.preventDefault();
        dropzone.classList.add('is-dragging');
      });
      dropzone.addEventListener('dragleave', (event) => {
        if (!dropzone.contains(event.relatedTarget)) dropzone.classList.remove('is-dragging');
      });
      dropzone.addEventListener('drop', (event) => {
        event.preventDefault();
        dropzone.classList.remove('is-dragging');
        if (applicationFields.disabled || !event.dataTransfer?.files.length) return;
        const transfer = new DataTransfer();
        Array.from(input.files || []).concat(Array.from(event.dataTransfer.files)).forEach((file) => transfer.items.add(file));
        input.files = transfer.files;
        renderSelectedFiles();
      });
    });

    dashboard.addEventListener('submit', async (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || !form.classList.contains('capital-supplement')) return;
      event.preventDefault();
      const status = form.nextElementSibling;
      const categoryInput = form.elements.namedItem('category');
      const filesInput = form.elements.namedItem('files');
      const submit = form.querySelector('button[type="submit"]');
      if (!(status instanceof HTMLElement)
        || !(categoryInput instanceof HTMLSelectElement)
        || !(filesInput instanceof HTMLInputElement)
        || !(submit instanceof HTMLButtonElement)) {
        throw new Error('Thiếu thành phần tải giấy tờ bổ sung.');
      }
      const files = Array.from(filesInput.files || []);
      if (!files.length || files.length > MAX_FILE_COUNT) {
        setStatus(status, `Chọn từ 1 đến ${MAX_FILE_COUNT} tệp.`, true);
        return;
      }
      if (files.reduce((total, file) => total + file.size, 0) > MAX_TOTAL_FILE_SIZE) {
        setStatus(status, 'Tổng dung lượng giấy tờ vượt quá 200 MB.', true);
        return;
      }
      const invalidFile = files.find((file) => {
        const extension = file.name.split('.').pop()?.toLowerCase();
        return !extension || !ALLOWED_EXTENSIONS.has(extension) || file.size === 0 || file.size > MAX_FILE_SIZE;
      });
      if (invalidFile) {
        setStatus(status, `Tệp "${invalidFile.name}" không đúng định dạng hoặc vượt quá 20 MB.`, true);
        return;
      }
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session?.user) {
        setStatus(status, `Phiên đăng nhập không hợp lệ. ${sessionError ? readableError(sessionError) : 'Vui lòng đăng nhập lại.'}`, true);
        return;
      }

      const user = sessionData.session.user;
      const applicationId = form.dataset.applicationId;
      const category = categoryInput.value;
      let uploaded = 0;
      submit.disabled = true;
      try {
        for (const file of files) {
          setStatus(status, `Đang bổ sung giấy tờ (${uploaded + 1}/${files.length}): ${file.name}`);
          const extension = file.name.split('.').pop().toLowerCase();
          const filePath = `${user.id}/${applicationId}/${category}/${crypto.randomUUID()}.${extension}`;
          const { error: uploadError } = await supabase.storage
            .from('capital-documents')
            .upload(filePath, file, { contentType: file.type || MIME_TYPES[extension], upsert: false });
          if (uploadError) throw uploadError;
          const { error: metadataError } = await supabase.from('capital_documents').insert({
            application_id: applicationId,
            owner_id: user.id,
            document_type: category,
            file_path: filePath,
            file_name: file.name,
            mime_type: file.type || MIME_TYPES[extension],
            file_size: file.size
          });
          if (metadataError) throw metadataError;
          uploaded += 1;
        }
        setStatus(status, `Đã bổ sung ${uploaded} giấy tờ vào hồ sơ.`);
        form.reset();
        await refreshDashboard(user);
      } catch (error) {
        console.error('Không thể bổ sung giấy tờ hồ sơ FINBIZ:', error);
        const partial = uploaded ? `Đã lưu ${uploaded}/${files.length} tệp. ` : '';
        setStatus(status, `${partial}Không thể bổ sung giấy tờ: ${readableError(error)}`, true);
      } finally {
        submit.disabled = false;
      }
    });

    applicationForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (currentWizardStep !== wizardPanels.length - 1) setWizardStep(wizardPanels.length - 1);
      for (let index = 0; index < wizardPanels.length; index += 1) {
        const valid = Array.from(wizardPanels[index].querySelectorAll('input, select, textarea'))
          .every((control) => !(control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement)
            || control.checkValidity());
        if (!valid) {
          setWizardStep(index);
          validateWizardPanel(wizardPanels[index]);
          return;
        }
      }
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) {
        setStatus(applicationStatus, `Không xác minh được phiên đăng nhập: ${readableError(sessionError)}`, true);
        return;
      }
      const user = sessionData.session?.user;
      if (!user) {
        setStatus(applicationStatus, 'Vui lòng đăng nhập bằng Google trước khi gửi hồ sơ.', true);
        return;
      }

      if (!savedDraftDocuments.length && !fileInputs.some((input) => input.files?.length)) {
        setWizardStep(2);
        setStatus(applicationStatus, 'Tải ít nhất một tài liệu trước khi gửi hồ sơ.', true);
        return;
      }

      submitApplicationButton.disabled = true;
      saveDraftButton.disabled = true;
      setStatus(applicationStatus, 'Đang lưu bản nháp, tài liệu và gửi hồ sơ...');
      let applicationId = activeDraftId;
      try {
        applicationId = await saveDraft(true);
        if (!applicationId) throw new Error('Không tạo được bản nháp hồ sơ.');
        const { error: submitError } = await supabase.rpc('submit_capital_application', {
          application_id: applicationId
        });
        if (submitError) throw submitError;

        setStatus(applicationStatus, `Đã gửi hồ sơ thành công. Mã tiếp nhận: ${applicationId}. FINBIZ sẽ liên hệ theo thông tin bạn đã cung cấp.`);
        setWorkflowStep(3);
        activeDraftId = null;
        savedDraftDocuments = [];
        applicationForm.reset();
        setWizardStep(0);
        renderSelectedFiles();
        await refreshDashboard(user);
      } catch (error) {
        console.error('Không thể lưu hồ sơ kết nối vốn:', error);
        const partialMessage = applicationId
          ? `Bản nháp ${applicationId} được giữ lại; bạn có thể tiếp tục sau khi xử lý lỗi: `
          : 'Chưa thể tạo bản nháp để gửi: ';
        setStatus(applicationStatus, `${partialMessage}${readableError(error)}. Vui lòng liên hệ 0358 608 830 để được hỗ trợ.`, true);
      } finally {
        submitApplicationButton.disabled = false;
        saveDraftButton.disabled = false;
      }
    });
  }
}