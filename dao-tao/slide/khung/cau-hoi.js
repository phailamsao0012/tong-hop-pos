import { hinhCon } from './benh.js';
import { bamMan } from './man-that.js';
import { boMa, goiMayChu, kho, node, haiCot } from './ui.js';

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
  const choices = cau.lua_chon ?? ['Đúng', 'Sai'];
  const indexes = choices.map((_, i) => i);
  const order = kho.web || cau.kieu === 'dung-sai' ? indexes : tron(indexes);
  const inputs = order.map(index => node('input', {
    name: 'dap-an', type: cau.nhieu ? 'checkbox' : 'radio', value: index,
  }));
  const view = node('fieldset', { class: 'quiz-options' },
    node('legend', {}, cau.nhieu ? 'Chọn các ý đúng' : 'Chọn một đáp án'),
    inputs.map((input, i) => node('label', { class: 'quiz-choice' }, input,
      node('span', { class: 'quiz-key', 'aria-hidden': 'true' }, 'ABCDEFGH'[i]), boMa(choices[order[i]]))));
  return {
    view,
    answer: () => {
      const values = inputs.filter(input => input.checked).map(input => Number(input.value));
      return values.length ? values : null;
    },
  };
}

function ghepCap(cau) {
  const labels = cau.ve_phai ?? tron([...new Set(cau.cap.map(pair => pair[1]))]);
  const left = cau.ve_trai ?? cau.cap.map(([from]) => from);
  const rows = left.map(from => node('select', { 'aria-label': 'Ghép với ' + from },
    node('option', { value: '' }, 'Chọn để ghép'), labels.map(label => node('option', { value: label }, boMa(label)))));
  const tokens = labels.map(label => node('span', {
    class: 'match-token', draggable: 'true',
    ondragstart(event) { event.dataTransfer.setData('text/plain', label); },
  }, boMa(label)));
  const table = node('div', { class: 'match-rows' }, left.map((from, index) => node('label', {
    class: 'match-row', ondragover(event) { event.preventDefault(); },
    ondrop(event) {
      event.preventDefault();
      const value = event.dataTransfer.getData('text/plain');
      if (labels.includes(value)) rows[index].value = value;
    },
  }, boMa(from), rows[index])));
  return {
    view: node('div', { class: 'stack', 'data-giu-phim': '' },
      node('p', {}, 'Kéo thả hoặc chọn mục tương ứng.'), node('div', { class: 'segmented' }, tokens), table),
    answer: () => rows.some(row => !row.value) ? null : rows.map(row => row.value),
  };
}

function bamHinh(cau) {
  const selected = new Set();
  const khiBam = (ma, label, chosen) => {
    if (chosen) selected.add(ma);
    else selected.delete(ma);
  };
  const con = cau.man ? null : hinhCon(cau.con, khiBam, true);
  return {
    view: con ? haiCot(con.hinh, con.danhSach) : bamMan(cau.man, khiBam),
    answer: () => selected.size ? [...selected] : null,
  };
}

function nhapSo(cau) {
  const fields = cau.truong.map(() => node('input', { type: 'number', step: 'any', min: '0', required: '', inputmode: 'decimal' }));
  return {
    view: node('div', { class: 'quiz-numbers' }, fields.map((field, index) => node('label', {}, cau.truong[index], field))),
    answer: () => fields.some(field => !Number.isFinite(field.valueAsNumber))
      ? null : fields.map(field => field.valueAsNumber),
  };
}

function thamKhao() {
  return { view: node('p', {}, 'Câu này dùng để ôn tập.'), answer: () => [] };
}

const kieuCau = {
  'ghep-cap': ghepCap,
  'bam-hinh': bamHinh,
  'tinh-huong': chonDapAn,
  'tinh-lieu': nhapSo,
  'tim-loi': chonDapAn,
  'dung-sai': chonDapAn,
};

function chamCucBo(question, values) {
  const key = question.cap?.map(([, phai]) => phai) ?? question.dap_an ?? [];
  const dung = key.length > 0 && (question.cap || question.truong
    ? values.length === key.length && values.every((value, i) => value === key[i])
    : bangNhau(values, key));
  const choices = question.lua_chon ?? (question.kieu === 'dung-sai' ? ['Đúng', 'Sai'] : []);
  return {
    dung, slide_lien_quan: question.slide_lien_quan, dap_an: question.cap ? undefined : key,
    cap_dung: !dung && question.cap ? question.cap : undefined,
    giai_thich: question.giai_thich ?? question.dap_an?.map(i => choices[i]).filter(Boolean).join(', ') ?? '',
  };
}

export function taoKiemTra(bai, denSlide, { ngay, sau } = {}) {
  let attempt;
  let index;
  let correct;
  let grade;
  let input;
  let sai;
  let id;
  let sending = false;
  const retry = node('div', { role: 'status' });
  const daGap = new Set();
  const scored = bai.cau_hoi.filter(q => !q.cho_duyet && !q.on_tap);
  const practice = scored.length < 5 ? bai.cau_hoi : bai.cau_hoi.filter(q => q.cho_duyet || q.on_tap);
  let onTap = false;
  const container = node('section', {
    class: 'quiz', 'aria-label': 'Câu hỏi tương tác',
    onkeydown(event) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || !attempt || grade !== null) return;
      const form = container.querySelector('form');
      if (!form || event.target.closest('select, textarea, input[type="number"]')) return;
      if (/^[1-9a-h]$/i.test(event.key)) {
        const input = form.querySelectorAll('.quiz-choice input')[/\d/.test(event.key) ? Number(event.key) - 1 : 'abcdefgh'.indexOf(event.key.toLowerCase())];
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

  async function gui(action) {
    if (sending) return;
    sending = true;
    retry.replaceChildren();
    try {
      await action();
    } catch {
      retry.replaceChildren(node('button', {
        type: 'button', class: 'button secondary', onclick: () => gui(action),
      }, 'Chưa lưu được, bấm để thử lại'));
    } finally {
      sending = false;
    }
  }

  function thuLai(luyen = onTap) {
    gui(async () => {
      if (kho.web) {
        const de = await goiMayChu('/api/bai/' + encodeURIComponent(bai.ma) + '/bat-dau', { on_tap: luyen });
        id = de.id;
        attempt = de.cau;
      } else {
        attempt = rutCau(luyen ? practice : scored, attempt, daGap);
        attempt.forEach(question => daGap.add(question));
      }
      onTap = luyen;
      index = 0;
      correct = 0;
      grade = null;
      input = undefined;
      sai = [];
      render();
      focusPrompt();
    });
  }

  function tiep() {
    gui(async () => {
      if (kho.web && index === attempt.length - 1) {
        const kq = await goiMayChu('/api/bai/lan/' + id + '/nop', {});
        correct = kq.dung;
        sai = kq.sai;
      }
      index++;
      grade = null;
      input = undefined;
      render();
      focusPrompt();
    });
  }

  function render() {
    if (!attempt) {
      container.replaceChildren(...[
        node('h3', { class: 'thi-ten' }, scored.length >= 5 ? 'Kiểm tra 5 câu' : 'Bài này chưa có bài kiểm tra'),
        scored.length >= 5 && node('p', { class: 'thi-luat' }, 'Đúng từ 4 câu là qua bài. Sai thì xem lại rồi làm lượt khác, không giới hạn số lần.'),
        node('div', { class: 'segmented' },
          scored.length >= 5 && node('button', { type: 'button', class: 'button primary',
            onclick: () => thuLai(false) }, 'Làm bài'),
          practice.length > 0 && node('button', { type: 'button', class: 'button secondary',
            onclick: () => thuLai(true) }, 'Ôn tập không tính điểm')), retry].filter(Boolean));
      return container;
    }

    if (index === attempt.length) {
      const passed = !onTap && attempt.length === 5 && correct >= 4;
      if (passed && !kho.web) kho.ghi(bai.ma, { qua_bai: true });
      container.replaceChildren(
        node('div', { class: 'quiz-result ' + (passed ? 'feedback-good' : 'feedback-bad') },
          node('h3', { tabindex: '-1', 'data-quiz-focus': '' }, onTap ? 'Đã ôn tập' : passed ? 'Đã qua bài' : 'Chưa qua bài'),
          node('p', { class: 'quiz-score', 'data-ket-qua': correct }, correct + ' / ' + attempt.length),
          node('p', {}, 'Câu đúng')),
        ...(sai.length ? [node('div', { class: 'quiz-review-list' }, node('h4', {}, 'Câu cần xem lại'),
          node('ul', {}, sai.map(question => node('li', {},
            node('span', {}, boMa(question.de)),
            node('button', { type: 'button', class: 'button secondary', onclick: () => denSlide(question.slide_lien_quan - 1) },
              'Xem lại phần này')))))] : []),
        node('div', { class: 'segmented' },
          node('button', { class: 'button ' + (passed ? 'secondary' : 'primary'), onclick: () => thuLai() }, 'Làm lại'),
          node('button', { class: 'button secondary', onclick() { if (sending) return; attempt = undefined; render(); container.querySelector('button')?.focus(); } }, 'Chọn lại chế độ'),
          passed && sau && node('a', { class: 'button primary', href: './bai.html?bai=' + sau.ma }, 'Học tiếp: ' + sau.ten),
          node('a', { class: 'button ' + (passed && !sau ? 'primary' : 'secondary'), href: ngay ? '/ngay/' + ngay : '/' }, ngay ? 'Về Ngày ' + ngay : 'Về lộ trình')), retry);
      return container;
    }

    const question = attempt[index];
    const head = node('h3', { tabindex: '-1', 'data-quiz-focus': '' }, boMa(question.de));
    const free = question.on_tap;
    input ??= free ? thamKhao() : question.lua_chon ? chonDapAn(question) : kieuCau[question.kieu](question);
    const errors = node('p', { 'aria-live': 'polite', class: 'feedback-bad' });
    const form = node('form', { class: 'stack', onsubmit(event) {
      event.preventDefault();
      const values = input.answer();
      if (values === null) {
        errors.textContent = 'Chọn hoặc nhập câu trả lời.';
        return;
      }
      gui(async () => {
        const saved = kho.web
          ? await goiMayChu('/api/bai/lan/' + id + '/chon', { cau: question.id, chon: values })
          : chamCucBo(question, values);
        grade = saved;
        correct += Number(grade.dung);
        if (!grade.dung && !free) sai.push(question);
        input.view.querySelectorAll('button, input, select').forEach(control => { control.disabled = true; });
        const dapAn = grade.dap_an?.map(String);
        input.view.querySelectorAll('.quiz-choice').forEach(o => {
          const o1 = o.querySelector('input');
          if (dapAn?.includes(o1.value)) o.classList.add('la-dung');
          else if (o1.checked && !grade.dung) o.classList.add('la-sai');
        });
        if (dapAn) input.view.querySelectorAll('.cm-chon').forEach(o => {
          if (dapAn.includes(o.dataset.vung)) o.classList.add('la-dung');
          else if (o.getAttribute('aria-pressed') === 'true') o.classList.add('la-sai');
        });
        input.view.querySelectorAll('[draggable]').forEach(token => { token.draggable = false; });
        render();
        focusPrompt();
      });
    } }, input.view, errors, node('button', { class: 'button primary' }, free ? 'Xem đáp án nguồn' : 'Kiểm tra'));
    // Lời giải chỉ nhắc lại đúng phương án thì thôi, phương án đúng đã tô xanh.
    const lapLai = grade && question.lua_chon?.some(o => o.replace(/\.$/, '') === grade.giai_thich?.replace(/\.$/, ''));
    const giaiThich = grade && !lapLai ? boMa(grade.giai_thich || (free ? 'Câu này để ôn tập, không chấm điểm.' : '')) : '';
    const footer = grade === null ? form : node('div', { class: 'stack' }, input.view,
      node('div', { class: 'stack quiz-feedback ' + (grade.dung ? 'quiz-feedback-good' : 'quiz-feedback-bad') },
        node('p', { class: grade.dung ? 'feedback-good' : 'feedback-bad', role: 'status', tabindex: '-1', 'data-quiz-feedback': '' },
          node('span', { class: 'feedback-symbol', 'aria-hidden': 'true' }, grade.dung ? '✓' : '×'),
          node('span', { 'data-grade-text': '' }, free ? 'Ôn tập' : grade.dung ? 'Đúng' : 'Chưa đúng')),
        giaiThich && node('p', {}, giaiThich),
        grade.cap_dung && node('dl', { class: 'cap-dung' }, grade.cap_dung.map(([trai, phai]) => node('div', {}, node('dt', {}, trai), node('dd', {}, phai)))),
        node('div', { class: 'segmented' },
          node('button', { class: 'button secondary', onclick: () => denSlide(grade.slide_lien_quan - 1) }, 'Xem lại phần này'),
          node('button', { class: 'button primary', onclick: tiep },
            index === attempt.length - 1 ? 'Xem kết quả' : 'Câu tiếp'))));
    const status = node('div', { class: 'tien-cau' }, node('p', { class: 'count' }, (onTap ? 'Ôn tập · ' : '') + 'Câu ' + (index + 1) + '/' + attempt.length),
      node('div', { 'aria-hidden': 'true' }, attempt.map((_, i) => node('span', { class: i < index ? 'xong' : i === index ? 'dang' : '' }))));
    container.replaceChildren(status,
      ...(question.ngu_canh ? [node('p', {}, question.ngu_canh)] : []), head, footer, retry);
    return container;
  }

  function focusPrompt() {
    (container.querySelector('[data-quiz-feedback]') ?? container.querySelector('[data-quiz-focus]'))?.focus();
  }

  return render;
}
