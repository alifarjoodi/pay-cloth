/*!
 * پیشنهاد استان و شهر — فهرست پیشنهادی (combobox) برای فیلدهای «استان» و «شهر»
 * داده‌ها از js/iran-locations.js خوانده می‌شوند؛ اگر آن فایل بارگذاری نشود، فیلدها مثل ورودی متنی معمولی کار می‌کنند.
 *
 * رفتار:
 * - با فوکوس روی «استان» همهٔ استان‌های ایران پیشنهاد می‌شوند و با هر حرف یا کلمه‌ای که کاربر تایپ کند، پیشنهادها به‌روز می‌شوند.
 * - پس از تأیید استان (انتخاب از فهرست یا تایپ کامل نام)، فیلد «شهر» فعال می‌شود و همهٔ شهرهای همان استان را پیشنهاد می‌دهد.
 * - با تغییر استان، شهر پاک و دوباره قفل می‌شود.
 */
(function (window, document) {
  'use strict';

  var locations = window.IRAN_LOCATIONS;
  if (!Array.isArray(locations) || !locations.length) return;

  var doc = document;

  /* ------------------------------------------------------------------
     نرمال‌سازی متن فارسی (برای جست‌وجو و تطبیق)
     ------------------------------------------------------------------ */
  // فاصله، نیم‌فاصله، نویسه‌های جهت‌دهی، کشیده و اعراب نادیده گرفته می‌شوند.
  var IGNORED = /[\s\u200c\u200e\u200f\u202a-\u202e\u2066-\u2069\u0640\u064b-\u0655\u0670]/;
  // حروف عربی و شکل‌های هم‌معنی به حروف فارسی تبدیل می‌شوند.
  var EQUIVALENT = {
    '\u064a': '\u06cc', // ي → ی
    '\u0649': '\u06cc', // ى → ی
    '\u0643': '\u06a9', // ك → ک
    '\u0622': '\u0627', // آ → ا
    '\u0623': '\u0627', // أ → ا
    '\u0625': '\u0627', // إ → ا
    '\u0624': '\u0648', // ؤ → و
    '\u0626': '\u06cc', // ئ → ی (قائم / قایم)
    '\u0629': '\u0647', // ة → ه
    '\u06c0': '\u0647'  // ۀ → ه
  };

  // متن نرمال‌شده به‌همراه نگاشت اندیس‌ها به متن اصلی (برای برجسته‌سازی بخش منطبق)
  function normalizeWithMap(value) {
    var text = String(value == null ? '' : value);
    var normalized = '';
    var map = [];
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (IGNORED.test(ch)) continue;
      normalized += EQUIVALENT[ch] || ch;
      map.push(i);
    }
    return { text: normalized, map: map };
  }

  function normalize(value) {
    return normalizeWithMap(value).text;
  }

  /* ------------------------------------------------------------------
     داده‌ها
     ------------------------------------------------------------------ */
  var provinces = locations.map(function (entry) {
    return {
      label: entry.province,
      norm: normalize(entry.province),
      cities: (entry.cities || []).map(function (city) {
        return { label: city, norm: normalize(city) };
      })
    };
  });

  function findExact(list, value) {
    var norm = normalize(value);
    if (!norm) return null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].norm === norm) return list[i];
    }
    return null;
  }

  /* ------------------------------------------------------------------
     جست‌وجو و برجسته‌سازی
     ------------------------------------------------------------------ */
  // هر کلمهٔ تایپ‌شده باید در نام گزینه باشد؛ واژهٔ «استان»/«شهر» در ابتدای عبارت نادیده گرفته می‌شود.
  function tokenize(query, prefixWord) {
    var tokens = [];
    var skipPrefix = !!prefixWord;
    String(query || '').split(/[\s\u200c]+/).forEach(function (word) {
      var token = normalize(word);
      if (!token) return;
      if (skipPrefix && token === normalize(prefixWord)) {
        skipPrefix = false;
        return;
      }
      skipPrefix = false;
      tokens.push(token);
    });
    return tokens;
  }

  // ابتدا گزینه‌هایی که با عبارت تایپ‌شده شروع می‌شوند، سپس بقیه (با حفظ ترتیب الفبایی)
  function filterItems(items, tokens) {
    var joined = tokens.join('');
    var matched = [];

    items.forEach(function (item, index) {
      for (var i = 0; i < tokens.length; i++) {
        if (item.norm.indexOf(tokens[i]) === -1) return;
      }
      var rank = item.norm.indexOf(joined) === 0 ? 0 : (item.norm.indexOf(tokens[0]) === 0 ? 1 : 2);
      matched.push({ item: item, rank: rank, index: index });
    });

    matched.sort(function (a, b) {
      return (a.rank - b.rank) || (a.index - b.index);
    });
    return matched.map(function (entry) { return entry.item; });
  }

  function highlight(label, tokens) {
    var norm = normalizeWithMap(label);
    var ranges = [];

    tokens.forEach(function (token) {
      var from = 0;
      var at;
      while ((at = norm.text.indexOf(token, from)) !== -1) {
        ranges.push([norm.map[at], norm.map[at + token.length - 1] + 1]);
        from = at + token.length;
      }
    });
    ranges.sort(function (a, b) { return a[0] - b[0]; });

    var fragment = doc.createDocumentFragment();
    var position = 0;
    ranges.forEach(function (range) {
      var start = Math.max(range[0], position);
      if (start >= range[1]) return; // هم‌پوشانی با بخش قبلی
      if (start > position) fragment.appendChild(doc.createTextNode(label.slice(position, start)));
      var mark = doc.createElement('mark');
      mark.textContent = label.slice(start, range[1]);
      fragment.appendChild(mark);
      position = range[1];
    });
    if (position < label.length) fragment.appendChild(doc.createTextNode(label.slice(position)));
    return fragment;
  }

  /* ------------------------------------------------------------------
     Combobox
     ------------------------------------------------------------------ */
  var MAX_HEIGHT = 256; // 16rem
  var MIN_HEIGHT = 132;
  var GAP = 8;

  function Combobox(input, list, config) {
    this.input = input;
    this.list = list;
    this.config = config;
    this.field = input.closest('.field');
    this.items = [];
    this.tokens = [];
    this.active = -1;
    this.isOpen = false;
    this.blurTimer = null;
    this.pointerOnList = false;
    this.bind();
  }

  Combobox.prototype.bind = function () {
    var self = this;
    var input = this.input;
    var list = this.list;

    function later(callback) {
      window.clearTimeout(self.blurTimer);
      self.blurTimer = window.setTimeout(callback, 150);
    }

    function closeAfterBlur() {
      self.close();
      self.config.onBlur();
    }

    input.addEventListener('focus', function () {
      self.refresh(false); // با فوکوس، همهٔ گزینه‌ها نشان داده می‌شوند
    });
    input.addEventListener('click', function () {
      if (!self.isOpen) self.refresh(false);
    });
    input.addEventListener('input', function () {
      self.config.onInput();
      self.refresh(true); // با هر حرف یا کلمه‌ای که تایپ شود، پیشنهادها به‌روز می‌شوند
    });
    input.addEventListener('change', function () {
      self.config.onInput(); // پر شدن خودکار مرورگر
    });
    input.addEventListener('keydown', function (event) {
      self.onKeydown(event);
    });
    input.addEventListener('blur', function () {
      if (self.pointerOnList) return; // کلیک یا لمس روی گزینه‌ها در جریان است
      later(closeAfterBlur);
    });

    // با کلیک روی گزینه‌ها فوکوس از ورودی گرفته نشود (روی نوار پیمایش دخالت نمی‌کنیم)
    list.addEventListener('mousedown', function (event) {
      var option = event.target.closest ? event.target.closest('[role="option"]') : null;
      if (option) event.preventDefault();
    });
    list.addEventListener('pointerdown', function () {
      self.pointerOnList = true;
    });
    function releasePointer() {
      if (!self.pointerOnList) return;
      self.pointerOnList = false;
      if (doc.activeElement !== input) later(closeAfterBlur);
    }
    doc.addEventListener('pointerup', releasePointer);
    doc.addEventListener('pointercancel', releasePointer);
    list.addEventListener('click', function (event) {
      var option = event.target.closest ? event.target.closest('[role="option"]') : null;
      if (!option || option.getAttribute('aria-disabled') === 'true') return;
      self.pick(Number(option.getAttribute('data-index')));
    });
    list.addEventListener('mousemove', function (event) {
      var option = event.target.closest ? event.target.closest('[role="option"]') : null;
      if (!option || option.getAttribute('aria-disabled') === 'true') return;
      var index = Number(option.getAttribute('data-index'));
      if (index !== self.active) self.setActive(index, false);
    });
  };

  // filter=false: همهٔ گزینه‌ها — filter=true: گزینه‌های منطبق با مقدار فعلی ورودی
  Combobox.prototype.refresh = function (filter) {
    var all = this.config.getItems();
    this.tokens = filter ? tokenize(this.input.value, this.config.prefixWord) : [];
    this.items = this.tokens.length ? filterItems(all, this.tokens) : all.slice();
    this.active = -1;
    this.render();
    this.show();
    this.place();

    // پس از تایپ، اولین پیشنهاد آمادهٔ انتخاب با Enter است
    if (this.tokens.length && this.items.length) this.setActive(0, true);
  };

  Combobox.prototype.render = function () {
    var self = this;
    var fragment = doc.createDocumentFragment();
    var valueNorm = normalize(this.input.value);

    this.items.forEach(function (item, index) {
      var option = doc.createElement('li');
      option.className = 'suggestions__option';
      option.id = self.list.id + '-option-' + index;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', 'false');
      option.setAttribute('data-index', String(index));
      if (item.norm === valueNorm) option.classList.add('is-current');
      option.appendChild(self.tokens.length ? highlight(item.label, self.tokens) : doc.createTextNode(item.label));
      fragment.appendChild(option);
    });

    if (!this.items.length) {
      var empty = doc.createElement('li');
      empty.className = 'suggestions__empty';
      empty.setAttribute('role', 'option');
      empty.setAttribute('aria-disabled', 'true');
      empty.textContent = this.config.emptyText;
      fragment.appendChild(empty);
    }

    this.list.textContent = '';
    this.list.appendChild(fragment);
    this.list.scrollTop = 0;
  };

  Combobox.prototype.show = function () {
    if (this.isOpen) return;
    this.isOpen = true;
    this.list.hidden = false;
    this.input.setAttribute('aria-expanded', 'true');
    if (this.field) this.field.classList.add('has-suggestions');
    var card = this.input.closest('.card');
    if (card) card.classList.add('has-suggestions');
  };

  Combobox.prototype.close = function () {
    window.clearTimeout(this.blurTimer);
    if (!this.isOpen) return;
    this.isOpen = false;
    this.active = -1;
    this.list.hidden = true;
    this.list.classList.remove('suggestions--up');
    this.input.setAttribute('aria-expanded', 'false');
    this.input.removeAttribute('aria-activedescendant');
    if (this.field) this.field.classList.remove('has-suggestions');
    var card = this.input.closest('.card');
    if (card) card.classList.remove('has-suggestions');
  };

  // اگر زیر ورودی جا نباشد، فهرست بالای آن باز می‌شود
  Combobox.prototype.place = function () {
    var rect = this.input.getBoundingClientRect();
    var viewport = window.visualViewport;
    var top = viewport ? viewport.offsetTop : 0;
    var height = viewport ? viewport.height : (window.innerHeight || doc.documentElement.clientHeight);
    var below = top + height - rect.bottom - GAP;
    var above = rect.top - top - GAP;
    var wanted = Math.min(MAX_HEIGHT, this.list.scrollHeight);
    var up = below < wanted && above > below;

    this.list.classList.toggle('suggestions--up', up);
    this.list.style.maxHeight = Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, up ? above : below)) + 'px';
  };

  Combobox.prototype.setActive = function (index, scroll) {
    var options = this.list.querySelectorAll('[role="option"]');
    var previous = options[this.active];
    if (previous) {
      previous.classList.remove('is-active');
      previous.setAttribute('aria-selected', 'false');
    }

    this.active = index;
    var option = options[index];
    if (!option) {
      this.input.removeAttribute('aria-activedescendant');
      return;
    }
    option.classList.add('is-active');
    option.setAttribute('aria-selected', 'true');
    this.input.setAttribute('aria-activedescendant', option.id);
    if (scroll) option.scrollIntoView({ block: 'nearest' });
  };

  Combobox.prototype.indexOfValue = function () {
    var norm = normalize(this.input.value);
    for (var i = 0; i < this.items.length; i++) {
      if (this.items[i].norm === norm) return i;
    }
    return -1;
  };

  Combobox.prototype.pick = function (index) {
    var item = this.items[index];
    if (!item) return;
    window.clearTimeout(this.blurTimer);
    this.input.value = item.label;
    this.close();
    this.config.onPick(item);
  };

  Combobox.prototype.onKeydown = function (event) {
    var key = event.key;

    if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault();
      if (!this.isOpen) this.refresh(false);
      var count = this.items.length;
      if (!count) return;
      var next;
      if (this.active < 0) {
        next = key === 'ArrowDown' ? Math.max(0, this.indexOfValue()) : count - 1;
      } else {
        next = (this.active + (key === 'ArrowDown' ? 1 : -1) + count) % count;
      }
      this.setActive(next, true);
      return;
    }

    if (key === 'Enter') {
      if (this.isOpen && this.active >= 0) {
        event.preventDefault(); // به‌جای ارسال فرم، گزینهٔ فعال انتخاب می‌شود
        this.pick(this.active);
      }
      return;
    }

    if (key === 'Escape' && this.isOpen) {
      event.preventDefault();
      this.close();
      return;
    }

    if (key === 'Tab') this.close();
  };

  /* ------------------------------------------------------------------
     راه‌اندازی فیلدهای استان و شهر
     ------------------------------------------------------------------ */
  var CITY_PLACEHOLDER = 'شهر را وارد کنید';
  var CITY_PLACEHOLDER_LOCKED = 'ابتدا استان را انتخاب کنید';

  var state = { province: null };
  var provinceCombo = null;
  var cityCombo = null;
  var cityInput = null;

  function init(options) {
    var provinceInput = doc.getElementById('province');
    var provinceList = doc.getElementById('province-listbox');
    var cityList = doc.getElementById('city-listbox');
    cityInput = doc.getElementById('city');
    if (!provinceInput || !cityInput || !provinceList || !cityList) return;

    var settings = options || {};

    function notify(input) {
      if (settings.onChange) settings.onChange(input);
    }

    function clearError(input) {
      if (settings.clearError) settings.clearError(input);
    }

    // استانِ تأییدشده را با مقدار ورودی همگام می‌کند و فیلد شهر را قفل یا باز می‌کند
    function syncProvince() {
      var match = findExact(provinces, provinceInput.value);
      if (match !== state.province) {
        state.province = match;
        if (cityCombo) cityCombo.close();
        cityInput.value = '';
        clearError(cityInput);
      }
      cityInput.disabled = !match;
      cityInput.placeholder = match ? CITY_PLACEHOLDER : CITY_PLACEHOLDER_LOCKED;
    }

    provinceCombo = new Combobox(provinceInput, provinceList, {
      prefixWord: 'استان',
      emptyText: 'استانی با این نام یافت نشد',
      getItems: function () { return provinces; },
      onInput: function () {
        syncProvince();
      },
      onPick: function () {
        syncProvince();
        notify(provinceInput);
        cityInput.focus(); // پس از تأیید استان، فهرست شهرهای همان استان باز می‌شود
      },
      onBlur: function () {
        var match = findExact(provinces, provinceInput.value);
        if (match) provinceInput.value = match.label;
        syncProvince();
      }
    });

    cityCombo = new Combobox(cityInput, cityList, {
      prefixWord: 'شهر',
      emptyText: 'شهری با این نام در این استان یافت نشد',
      getItems: function () { return state.province ? state.province.cities : []; },
      onInput: function () {
        notify(cityInput);
      },
      onPick: function () {
        notify(cityInput);
      },
      onBlur: function () {
        var match = findExact(state.province ? state.province.cities : [], cityInput.value);
        if (match) cityInput.value = match.label;
      }
    });

    syncProvince();
  }

  function close() {
    if (provinceCombo) provinceCombo.close();
    if (cityCombo) cityCombo.close();
  }

  // پس از پاک شدن فرم (شروع دوباره)
  function reset() {
    close();
    state.province = null;
    if (cityInput) {
      cityInput.disabled = true;
      cityInput.placeholder = CITY_PLACEHOLDER_LOCKED;
    }
  }

  window.LocationSuggest = {
    init: init,
    close: close,
    reset: reset,
    isProvince: function (value) { return !!findExact(provinces, value); }
  };
})(window, document);
