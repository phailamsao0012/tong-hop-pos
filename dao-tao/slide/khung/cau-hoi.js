import { hinhCon } from './benh.js';
import { kho, nhanDuyet, node, haiCot } from './ui.js';

function tron(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function rutCau(nganHang, truoc = [], daGap = new Set()) {
  const unused = nganHang.filter(q => !daGap.has(q));
  const preferred = unused.length ? unused : nganHang.filter(q => !truoc.includes(q));
  const fill = nganHang.filter(q => !preferred.includes(q));
  const draw = tron([...tron(preferred), ...tron(fill)].slice(0, 5));
  if (draw.length > 1 && draw.every((q, i) => q === truoc[i])) draw.push(draw.shift());
  return draw;
}

const bangNhau = (a, b) => a.length === b.length && a.every(value => b.includes(value));

function chonDapAn(cau) {
  const choices = cau.kieu === 'dung-sai' ? ['Đúng', 'Sai'] : cau.lua_chon;
  const inputs = choices.map((text, index) => node('input', {
    name: 'dap-an', type: cau.nhieu ? 'checkbox' : 'radio', value: index,
  }));
  const view = node('fieldset', { class: 'quiz-options' },
    node('legend', {}, cau.nhieu ? 'Chọn các ý đúng' : 'Chọn một đáp án'),
    inputs.map((input, i) => node('label', { class: 'quiz-choice' }, input,
      node('span', { class: 'quiz-key', 'aria-hidden': 'true' }, i + 1), choices[i])));
  return {
    view,
    answer: () => {
      const values = inputs.filter(input => input.checked).map(input => Number(input.value));
      return values.length ? bangNhau(values, cau.dap_an) : null;
    },
  };
}

function ghepCap(cau) {
  const labels = tron([...new Set(cau.cap.map(pair => pair[1]))]);
  const rows = cau.cap.map(([from]) => node('select', { 'aria-label': 'Ghép với ' + from },
    node('option', { value: '' }, 'Chọn để ghép'), labels.map(label => node('option', { value: label }, label))));
  const tokens = labels.map(label => node('span', {
    class: 'match-token', draggable: 'true',
    ondragstart(event) { event.dataTransfer.setData('text/plain', label); },
  }, label));
  const table = node('div', { class: 'match-rows' }, cau.cap.map(([from], index) => node('label', {
    class: 'match-row', ondragover(event) { event.preventDefault(); },
    ondrop(event) {
      event.preventDefault();
      const value = event.dataTransfer.getData('text/plain');
      if (labels.includes(value)) rows[index].value = value;
    },
  }, from, rows[index])));
  return {
    view: node('div', { class: 'stack', 'data-giu-phim': '' },
      node('p', {}, 'Kéo thả hoặc chọn mục tương ứng.'), node('div', { class: 'segmented' }, tokens), table),
    answer: () => rows.some(row => !row.value) ? null : rows.every((row, index) => row.value === cau.cap[index][1]),
  };
}

function bamHinh(cau) {
  const selected = new Set();
  const { hinh, danhSach } = hinhCon(cau.con, (ma, label, chosen) => {
    if (chosen) selected.add(ma);
    else selected.delete(ma);
  }, true);
  return {
    view: haiCot(hinh, danhSach),
    answer: () => selected.size ? bangNhau([...selected], cau.dap_an) : null,
  };
}

function nhapSo(cau) {
  const fields = cau.truong.map(() => node('input', { type: 'number', step: 'any', min: '0', required: '', inputmode: 'decimal' }));
  return {
    view: node('div', { class: 'quiz-numbers' }, fields.map((field, index) => node('label', {}, cau.truong[index], field))),
    answer: () => fields.some(field => !Number.isFinite(field.valueAsNumber))
      ? null : fields.every((field, index) => field.valueAsNumber === cau.dap_an[index]),
  };
}

const chuanHoa = value => value.normalize('NFC').toLocaleLowerCase('vi')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function dienTheoNguon(cau) {
  const input = node('textarea', { rows: '3', required: '' });
  return {
    view: node('label', { class: 'stack' }, 'Nhập câu trả lời để đối chiếu với đáp án nguồn', input),
    answer: () => chuanHoa(input.value) ? chuanHoa(input.value) === chuanHoa(cau.dap_an_chu) : null,
  };
}

function thamKhao() {
  return { view: node('p', {}, 'Câu này dùng để ôn tập.'), answer: () => false };
}

const kieuCau = {
  'ghep-cap': ghepCap,
  'bam-hinh': bamHinh,
  'tinh-huong': chonDapAn,
  'tinh-lieu': nhapSo,
  'tim-loi': chonDapAn,
  'dung-sai': chonDapAn,
};

export function taoKiemTra(bai, denSlide) {
  let attempt;
  let index;
  let correct;
  let grade;
  let input;
  let sai;
  const daGap = new Set();
  const scored = bai.cau_hoi.filter(q => !q.cho_duyet && !q.on_tap);
  const practice = bai.cau_hoi.filter(q => q.cho_duyet || q.on_tap);
  let onTap = false;
  const container = node('section', {
    class: 'quiz', 'aria-label': 'Câu hỏi tương tác',
    onkeydown(event) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || !attempt || grade !== null) return;
      const form = container.querySelector('form');
      if (!form || event.target.closest('select, textarea, input[type="number"]')) return;
      if (/^[1-9]$/.test(event.key)) {
        const input = form.querySelectorAll('.quiz-choice input')[Number(event.key) - 1];
        if (!input) return;
        event.preventDefault();
        input.click();
        input.focus();
      } else if (event.key === 'Enter' && !event.target.closest('button, a')) {
        event.preventDefault();
        form.requestSubmit();
      }
    },
  });

  function thuLai(luyen = onTap) {
    onTap = luyen;
    attempt = rutCau(luyen ? practice : scored, attempt, daGap);
    attempt.forEach(question => daGap.add(question));
    index = 0;
    correct = 0;
    grade = null;
    input = undefined;
    sai = [];
    render();
  }

  function render() {
    if (!attempt) {
      container.replaceChildren(
        node('p', {}, scored.length >= 5 ? 'Trả lời đúng ít nhất 4 trên 5 câu để qua bài.'
          : scored.length > 0 ? 'Chưa đủ 5 câu tính điểm để xác nhận qua bài.' : 'Chưa có câu tính điểm.'),
        node('div', { class: 'segmented' },
          scored.length > 0 && node('button', { type: 'button', class: 'button primary',
            onclick() { thuLai(false); focusPrompt(); } }, 'Bắt đầu'),
          practice.length > 0 && node('button', { type: 'button', class: 'button secondary',
            onclick() { thuLai(true); focusPrompt(); } }, 'Ôn tập không tính điểm')));
      return container;
    }

    if (index === attempt.length) {
      const passed = !onTap && attempt.length === 5 && correct >= 4;
      if (passed) kho.ghi(bai.ma, { qua_bai: true });
      container.replaceChildren(
        node('div', { class: 'quiz-result ' + (passed ? 'feedback-good' : 'feedback-bad') },
          node('h3', { tabindex: '-1', 'data-quiz-focus': '' }, onTap ? 'Đã ôn tập' : passed ? 'Đã qua bài' : 'Chưa qua bài'),
          node('p', { class: 'quiz-score', 'data-ket-qua': correct }, correct + ' / ' + attempt.length),
          node('p', {}, 'Câu đúng')),
        ...(sai.length ? [node('div', { class: 'quiz-review-list' }, node('h4', {}, 'Câu cần xem lại'),
          node('ul', {}, sai.map(question => node('li', {},
            node('span', {}, question.de),
            node('button', { type: 'button', class: 'button secondary', onclick: () => denSlide(question.slide_lien_quan - 1) },
              'Xem lại slide')))))] : []),
        node('div', { class: 'segmented' },
          node('button', { class: 'button secondary', onclick() { thuLai(); focusPrompt(); } }, 'Làm lại'),
          node('button', { class: 'button secondary', onclick() { attempt = undefined; render(); container.querySelector('button')?.focus(); } }, 'Chọn lại chế độ'),
          node('a', { class: 'button primary', href: './index.html' }, 'Về khoá học')));
      return container;
    }

    const question = attempt[index];
    const head = node('h3', { tabindex: '-1', 'data-quiz-focus': '' }, question.de);
    const free = question.on_tap;
    input ??= free ? thamKhao() : question.dap_an_chu ? dienTheoNguon(question) : kieuCau[question.kieu](question);
    const errors = node('p', { 'aria-live': 'polite', class: 'feedback-bad' });
    const form = node('form', { class: 'stack', onsubmit(event) {
      event.preventDefault();
      grade = input.answer();
      if (grade === null) {
        errors.textContent = 'Chọn hoặc nhập câu trả lời.';
        return;
      }
      correct += Number(grade);
      if (!grade && !free) sai.push(question);
      input.view.querySelectorAll('button, input, select').forEach(control => { control.disabled = true; });
      input.view.querySelectorAll('[draggable]').forEach(token => { token.draggable = false; });
      render();
      focusPrompt();
    } }, input.view, errors, node('button', { class: 'button primary' }, free ? 'Xem đáp án nguồn' : 'Kiểm tra'));
    const footer = grade === null ? form : node('div', { class: 'stack' }, input.view,
      node('div', { class: 'stack quiz-feedback ' + (grade ? 'quiz-feedback-good' : 'quiz-feedback-bad') },
        node('p', { class: grade ? 'feedback-good' : 'feedback-bad', role: 'status', tabindex: '-1', 'data-quiz-feedback': '' },
          node('span', { class: 'feedback-symbol', 'aria-hidden': 'true' }, grade ? '✓' : '×'),
          node('span', { 'data-grade-text': '' }, free ? 'Ôn tập' : grade ? 'Đúng' : 'Chưa đúng')),
        node('p', {}, question.giai_thich ||
          (question.dap_an_chu ?? question.dap_an?.map(i =>
            (question.kieu === 'dung-sai' ? ['Đúng', 'Sai'] : question.lua_chon)?.[i]).filter(Boolean).join(', ')) ||
          (free ? 'Nguồn chưa có đáp án chấm tự động.' : '')),
        node('div', { class: 'segmented' },
          node('button', { class: 'button secondary', onclick: () => denSlide(question.slide_lien_quan - 1) }, 'Xem lại slide này'),
          node('button', { class: 'button primary', onclick() { index++; grade = null; input = undefined; render(); focusPrompt(); } },
            index === attempt.length - 1 ? 'Xem kết quả' : 'Câu tiếp'))));
    const status = node('p', { class: 'count' }, (onTap ? 'Ôn tập · ' : '') + 'Câu ' + (index + 1) + ' / ' + attempt.length);
    container.replaceChildren(status, ...(question.cho_duyet ? [nhanDuyet()] : []),
      ...(question.ngu_canh ? [node('p', {}, question.ngu_canh)] : []), head, footer);
    return container;
  }

  function focusPrompt() {
    (container.querySelector('[data-quiz-feedback]') ?? container.querySelector('[data-quiz-focus]'))?.focus();
  }

  return render;
}
