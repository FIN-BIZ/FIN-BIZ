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
const otpControls = document.getElementById('capitalOtpControls');
const otpInput = document.getElementById('capitalOtp');
const verifyOtpButton = document.getElementById('capitalVerifyOtp');
const applicationForm = document.getElementById('capitalLeadForm');
const applicationFields = document.getElementById('capitalApplicationFields');
const applicationStatus = document.getElementById('capitalApplicationStatus');
const fileInputs = Array.from(document.querySelectorAll('[data-document-category]'));
const uploadCount = document.getElementById('capitalUploadCount');
const uploadSize = document.getElementById('capitalUploadSize');
const categoryFileLists = Array.from(document.querySelectorAll('[data-category-files]'));
const MAX_FILE_COUNT = 30;
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_TOTAL_FILE_SIZE = 200 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'jpg', 'jpeg', 'png']);
const DOCUMENT_CATEGORIES = new Set(['legal', 'financial', 'operational', 'collateral']);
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

const normalizePhone = (value) => {
  const phone = value.trim().replace(/[\s()-]/g, '');
  const e164 = phone.startsWith('0')
    ? `+84${phone.slice(1)}`
    : phone.startsWith('84')
      ? `+${phone}`
      : phone;
  return /^\+[1-9]\d{7,14}$/.test(e164) ? e164 : null;
};

const readableError = (error) => {
  const originalMessage = String(error?.message || '');
  const message = originalMessage.toLowerCase();
  const code = String(error?.code || '').toLowerCase();
  const status = Number(error?.status);
  const serverDetails = [
    code ? `mã ${code}` : '',
    Number.isFinite(status) && status > 0 ? `HTTP ${status}` : '',
    originalMessage && originalMessage.toLowerCase() !== code ? originalMessage : ''
  ].filter(Boolean).join(' · ');

  // Kiểm tra rate limit trước lỗi gửi email tổng quát.
  if (
    status === 429
    || code === 'over_email_send_rate_limit'
    || code === 'over_sms_send_rate_limit'
    || message.includes('rate limit')
    || message.includes('too many requests')
    || message.includes('only request this after')
  ) {
    return 'Supabase đang giới hạn gửi mã SMS hoặc yêu cầu đang trong thời gian chờ. Đừng yêu cầu gửi lại liên tục; hãy đợi cooldown rồi thử một lần. Nếu vẫn lỗi, kiểm tra Authentication → Rate Limits và log của nhà cung cấp SMS.';
  }

  if (message.includes('sms') || message.includes('phone')) {
    return `Không thể xử lý OTP SMS${serverDetails ? ` (${serverDetails})` : ''}. Kiểm tra nhà cung cấp SMS và mẫu tin nhắn trong Supabase → Authentication → Providers → Phone, cùng log xác thực của dự án.`;
  }

  return `Không thể hoàn tất yêu cầu${serverDetails ? ` (${serverDetails})` : ''}. Kiểm tra Authentication → Logs hoặc thử lại sau.`;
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
  || !(otpControls instanceof HTMLElement)
  || !(otpInput instanceof HTMLInputElement)
  || !(verifyOtpButton instanceof HTMLButtonElement)
  || !(applicationForm instanceof HTMLFormElement)
  || !(applicationFields instanceof HTMLFieldSetElement)
  || !(applicationStatus instanceof HTMLElement)
  || !fileInputs.length
  || fileInputs.some((input) => !(input instanceof HTMLInputElement))
  || !(uploadCount instanceof HTMLElement)
  || !(uploadSize instanceof HTMLElement)
  || categoryFileLists.length !== DOCUMENT_CATEGORIES.size) {
  throw new Error('Thiếu thành phần cần thiết trên trang Kết nối vốn.');
}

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
        appendText(identity, 'h4', '', application.company);
        appendText(identity, 'p', 'capital-application-card-meta', `Mã hồ sơ ${application.id} · Gửi ${formatDate(application.created_at)}`);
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
          appendText(fact, 'dd', '', value);
          facts.append(fact);
        }
        card.append(facts);
        renderAssessment(card, application, appDocuments);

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
    const refreshDashboard = async (user) => {
      const request = ++dashboardRequest;
      setStatus(authStatus, 'Đang tải hồ sơ của bạn...');
      const { data: applications, error: applicationsError } = await supabase
        .from('capital_applications')
        .select('id, company, business_type, funding_need, amount, status, created_at, industry, founded_year, collateral_status')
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
      dashboard.hidden = true;
      applicationForm.hidden = false;
      applicationForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    const setSession = (user) => {
      authForm.hidden = Boolean(user);
      sessionPanel.hidden = !user;
      applicationFields.disabled = !user;
      if (user) {
        sessionEmail.textContent = user.phone || 'Đã xác thực';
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
        dashboard.hidden = true;
        applicationForm.hidden = false;
        applicationsList.replaceChildren();
        sessionEmail.textContent = '';
        otpControls.hidden = true;
        otpInput.required = false;
        otpInput.value = '';
        setStatus(authStatus, 'Nhập số điện thoại để nhận mã OTP qua SMS.');
      }
    };

    authForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const phoneInput = authForm.elements.namedItem('phone');
      if (!(phoneInput instanceof HTMLInputElement)) throw new Error('Thiếu trường số điện thoại đăng nhập.');
      const button = authForm.querySelector('button[type="submit"]');
      if (!(button instanceof HTMLButtonElement)) throw new Error('Thiếu nút gửi mã OTP.');

      const phone = normalizePhone(phoneInput.value);
      if (!phone) {
        setStatus(authStatus, 'Nhập số điện thoại hợp lệ theo định dạng +84 9xx xxx xxx hoặc 09xx xxx xxx.', true);
        phoneInput.focus();
        return;
      }

      button.disabled = true;
      setStatus(authStatus, 'Đang gửi mã OTP qua SMS...');
      try {
        const { error } = await supabase.auth.signInWithOtp({
          phone
        });
        if (error) throw error;
        phoneInput.value = phone;
        otpControls.hidden = false;
        otpInput.required = true;
        otpInput.focus();
        setStatus(authStatus, `Đã gửi mã OTP đến ${phone}. Nhập mã SMS để tiếp tục.`);
      } catch (error) {
        console.error('Không gửi được mã OTP SMS FINBIZ:', error);
        setStatus(authStatus, `Không thể gửi mã OTP: ${readableError(error)}`, true);
      } finally {
        button.disabled = false;
      }
    });

    verifyOtpButton.addEventListener('click', async () => {
      const phoneInput = authForm.elements.namedItem('phone');
      const phone = phoneInput instanceof HTMLInputElement ? normalizePhone(phoneInput.value) : null;
      const token = otpInput.value.trim();
      if (!phone) {
        setStatus(authStatus, 'Nhập lại số điện thoại đã nhận mã OTP.', true);
        return;
      }
      if (!/^\d{4,10}$/.test(token)) {
        setStatus(authStatus, 'Nhập mã OTP gồm 4 đến 10 chữ số trong tin nhắn SMS.', true);
        otpInput.focus();
        return;
      }

      verifyOtpButton.disabled = true;
      setStatus(authStatus, 'Đang xác minh mã OTP...');
      try {
        const { error } = await supabase.auth.verifyOtp({ phone, token, type: 'sms' });
        if (error) throw error;
        setStatus(authStatus, 'Xác minh thành công. Đang mở hồ sơ bảo mật...');
      } catch (error) {
        console.error('Không xác minh được mã OTP FINBIZ:', error);
        setStatus(authStatus, `Mã OTP không hợp lệ hoặc đã hết hạn: ${readableError(error)}`, true);
      } finally {
        verifyOtpButton.disabled = false;
      }
    });
    otpInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        verifyOtpButton.click();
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
      const totalSize = selectedFiles.reduce((total, file) => total + file.size, 0);
      uploadCount.textContent = `${selectedFiles.length}/${MAX_FILE_COUNT} tệp đã chọn`;
      uploadSize.textContent = `${(totalSize / (1024 * 1024)).toFixed(2)} MB / 200 MB`;
    };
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
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) {
        setStatus(applicationStatus, `Không xác minh được phiên đăng nhập: ${readableError(sessionError)}`, true);
        return;
      }
      const user = sessionData.session?.user;
      if (!user) {
        setStatus(applicationStatus, 'Vui lòng đăng nhập qua email trước khi gửi hồ sơ.', true);
        return;
      }

      const categorizedFiles = fileInputs.flatMap((input) => {
        const category = input.dataset.documentCategory;
        if (!category || !DOCUMENT_CATEGORIES.has(category)) return [];
        return Array.from(input.files || []).map((file) => ({ file, category }));
      });
      const files = categorizedFiles.map(({ file }) => file);
      if (!files.length || files.length > MAX_FILE_COUNT) {
        setStatus(applicationStatus, `Chọn từ 1 đến ${MAX_FILE_COUNT} tệp hồ sơ.`, true);
        return;
      }
      if (files.reduce((total, file) => total + file.size, 0) > MAX_TOTAL_FILE_SIZE) {
        setStatus(applicationStatus, 'Tổng dung lượng hồ sơ vượt quá 200 MB.', true);
        return;
      }
      const invalidFile = files.find((file) => {
        const extension = file.name.split('.').pop()?.toLowerCase();
        return !extension || !ALLOWED_EXTENSIONS.has(extension) || file.size === 0 || file.size > MAX_FILE_SIZE;
      });
      if (invalidFile) {
        setStatus(applicationStatus, `Tệp "${invalidFile.name}" không đúng định dạng hoặc vượt quá 20 MB.`, true);
        return;
      }

      const submitButton = applicationForm.querySelector('button[type="submit"]');
      if (!(submitButton instanceof HTMLButtonElement)) throw new Error('Thiếu nút gửi hồ sơ.');
      submitButton.disabled = true;
      setStatus(applicationStatus, 'Đang lưu thông tin và tải hồ sơ lên kho riêng tư...');

      let applicationId;
      try {
        const formData = new FormData(applicationForm);
        const { data: application, error: applicationError } = await supabase
          .from('capital_applications')
          .insert({
            owner_id: user.id,
            business_type: String(formData.get('businessType') || ''),
            funding_need: String(formData.get('loanProduct') || ''),
            amount: String(formData.get('loanAmount') || ''),
            company: String(formData.get('company') || ''),
            representative: String(formData.get('fullname') || ''),
            phone: String(formData.get('phone') || ''),
            note: String(formData.get('note') || ''),
            tax_code: String(formData.get('taxCode') || ''),
            industry: String(formData.get('industry') || ''),
            founded_year: Number(formData.get('foundedYear') || 0) || null,
            business_address: String(formData.get('businessAddress') || ''),
            website: String(formData.get('website') || ''),
            loan_purpose: String(formData.get('loanPurpose') || ''),
            loan_term: String(formData.get('loanTerm') || ''),
            collateral_status: String(formData.get('collateralStatus') || '')
          })
          .select('id')
          .single();
        if (applicationError) throw applicationError;
        applicationId = application.id;

        for (const [index, { file, category }] of categorizedFiles.entries()) {
          setStatus(applicationStatus, `Đang tải hồ sơ lên kho riêng tư (${index + 1}/${categorizedFiles.length}): ${file.name}`);
          const extension = file.name.split('.').pop().toLowerCase();
          const filePath = `${user.id}/${application.id}/${category}/${crypto.randomUUID()}.${extension}`;
          const { error: uploadError } = await supabase.storage
            .from('capital-documents')
            .upload(filePath, file, { contentType: file.type || MIME_TYPES[extension], upsert: false });
          if (uploadError) throw uploadError;

          const { error: metadataError } = await supabase.from('capital_documents').insert({
            application_id: application.id,
            owner_id: user.id,
            document_type: category,
            file_path: filePath,
            file_name: file.name,
            mime_type: file.type || MIME_TYPES[extension],
            file_size: file.size
          });
          if (metadataError) throw metadataError;
        }

        setStatus(applicationStatus, `Đã gửi hồ sơ thành công. Mã tiếp nhận: ${application.id}. FINBIZ sẽ liên hệ theo thông tin bạn đã cung cấp.`);
        applicationForm.reset();
        renderSelectedFiles();
        await refreshDashboard(user);
      } catch (error) {
        console.error('Không thể lưu hồ sơ kết nối vốn:', error);
        const partialMessage = applicationId
          ? `Thông tin đã tạo mã ${applicationId}, nhưng chưa thể xác nhận tải đủ tài liệu: `
          : 'Chưa thể lưu thông tin hồ sơ: ';
        setStatus(applicationStatus, `${partialMessage}${readableError(error)}. Vui lòng liên hệ 0358 608 830 để được hỗ trợ.`, true);
      } finally {
        submitButton.disabled = false;
      }
    });
  }
}