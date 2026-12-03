/*!
 * تسویه حساب — تعامل فرم و انیمیشن‌ها با GSAP
 * اگر GSAP بارگذاری نشود یا کاربر «کاهش حرکت» را فعال کرده باشد، صفحه بدون انیمیشن کار می‌کند.
 */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var gsap = window.gsap;
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var animate = !!gsap && !reducedMotion;

  var TOTAL_STEPS = 4;
  var STEP_NAMES = { 2: 'اطلاعات', 3: 'پرداخت', 4: 'تأیید' };

  var $ = function (selector, context) {
    return (context || doc).querySelector(selector);
  };
  var $$ = function (selector, context) {
    return Array.prototype.slice.call((context || doc).querySelectorAll(selector));
  };
  var panelOf = function (step) {
    return $('.step-panel[data-step="' + step + '"]');
  };

  var form = $('#checkout-form');
  var progress = $('.stepper__progress');
  var stepItems = $$('.stepper__step');
  var liveRegion = $('#step-live');
  var continueBtn = $('#continue-btn');
  var payBtn = $('#pay-btn');
  var restartBtn = $('#restart-btn');
  var radioCards = $$('.radio-card');
  var locationSuggest = window.LocationSuggest;

  var currentStep = 2;
  var busy = false;

  /* ------------------------------------------------------------------
     کمکی‌ها
     ------------------------------------------------------------------ */
  function toEnglishDigits(value) {
    return String(value)
      .replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); })
      .replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); });
  }

  function toPersianDigits(value) {
    return String(value).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.charAt(d); });
  }

  function scrollToTop() {
    if (window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: animate ? 'smooth' : 'auto' });
    }
  }

  /* ------------------------------------------------------------------
     انیمیشن ورود
     ------------------------------------------------------------------ */
  function runIntro() {
    if (!animate) {
      root.classList.remove('js-anim');
      return;
    }

    try {
      // مقادیر پایانی صریح‌اند (fromTo)، چون تا پیش از شروع انیمیشن عناصر با CSS پنهان شده‌اند.
      var tl = gsap.timeline({
        defaults: { ease: 'power3.out' },
        onComplete: function () { root.classList.remove('js-anim'); }
      });

      tl.fromTo('.checkout__title', { y: -20, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5 })
        .fromTo('.checkout__subtitle', { y: -12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45 }, '-=0.38')
        .fromTo('.stepper__track',
          { scaleX: 0, autoAlpha: 0, transformOrigin: 'left center' },
          { scaleX: 1, autoAlpha: 1, duration: 0.6, ease: 'power2.inOut' }, '-=0.25')
        .fromTo('.stepper__dot', { scale: 0, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.4, ease: 'back.out(2.2)', stagger: 0.06 }, '-=0.48')
        .fromTo('.stepper__label', { y: 10, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.35, stagger: 0.05 }, '-=0.4')
        .fromTo('.stepper__progress', { width: '0%' }, { width: (currentStep / TOTAL_STEPS) * 100 + '%', duration: 0.8, ease: 'power2.inOut' }, '-=0.55')
        .fromTo('.step-panel[data-step="2"] .card', { y: 34, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.55, stagger: 0.12 }, '-=0.5')
        .fromTo('.step-panel[data-step="2"] .field', { x: 22, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.4, stagger: 0.035 }, '-=0.37')
        .fromTo('#continue-btn', { y: 18, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45 }, '-=0.28')
        .add(function () { sheen(continueBtn); }, '-=0.1');
    } catch (error) {
      root.classList.remove('js-anim');
    }
  }

  /* ------------------------------------------------------------------
     دکمه‌ها: درخشش، بزرگ‌نمایی نرم و حالت بارگذاری
     ------------------------------------------------------------------ */
  function sheen(button) {
    if (!animate || !button) return;
    var el = $('.button__sheen', button);
    if (!el) return;
    gsap.fromTo(el, { xPercent: 130 }, { xPercent: -260, duration: 0.9, ease: 'power2.inOut', overwrite: true });
  }

  function bindButton(button) {
    if (!animate || !button) return;

    button.addEventListener('mouseenter', function () {
      gsap.to(button, { scale: 1.015, duration: 0.25, ease: 'power2.out', overwrite: 'auto' });
      sheen(button);
    });
    button.addEventListener('mouseleave', function () {
      gsap.to(button, { scale: 1, duration: 0.3, ease: 'power2.out', overwrite: 'auto' });
    });
    button.addEventListener('pointerdown', function () {
      gsap.to(button, { scale: 0.985, duration: 0.08, ease: 'power2.out', overwrite: 'auto' });
    });
    button.addEventListener('pointerup', function () {
      gsap.to(button, { scale: 1.015, duration: 0.25, ease: 'back.out(2)', overwrite: 'auto' });
    });
  }

  function withLoading(button, done) {
    var label = $('.button__label', button);
    var spinner = $('.button__spinner', button);
    var originalText = label.textContent;

    button.disabled = true;
    button.classList.add('is-loading');
    label.textContent = button.getAttribute('data-loading-text') || originalText;

    var spin = animate ? gsap.to(spinner, { rotation: 360, duration: 0.8, ease: 'none', repeat: -1 }) : null;

    window.setTimeout(function () {
      if (spin) {
        spin.kill();
        gsap.set(spinner, { rotation: 0 });
      }
      button.disabled = false;
      button.classList.remove('is-loading');
      label.textContent = originalText;
      done();
    }, reducedMotion ? 0 : 500);
  }

  /* ------------------------------------------------------------------
     نوار مراحل و جابه‌جایی بین مرحله‌ها
     ------------------------------------------------------------------ */
  function updateStepper(step) {
    stepItems.forEach(function (item) {
      var n = Number(item.getAttribute('data-step'));
      item.classList.toggle('is-done', n <= step);
      item.classList.toggle('is-current', n === step);
      item.classList.toggle('is-upcoming', n > step);
      if (n === step) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });

    var ratio = (step / TOTAL_STEPS) * 100;
    if (animate) {
      gsap.to(progress, { width: ratio + '%', duration: 0.8, ease: 'power2.inOut', overwrite: true });

      var dot = $('.stepper__dot', stepItems[step - 1]);
      gsap.fromTo(dot,
        { scale: 0.55, boxShadow: '0 0 0 0 rgba(111, 108, 255, 0.6)' },
        { scale: 1, boxShadow: '0 0 0 12px rgba(111, 108, 255, 0)', duration: 0.9, ease: 'elastic.out(1, 0.55)', overwrite: 'auto' }
      );
    } else {
      progress.style.width = ratio + '%';
    }
  }

  function announce(step) {
    if (!liveRegion) return;
    liveRegion.textContent = 'مرحلهٔ ' + toPersianDigits(step) + ' از ' + toPersianDigits(TOTAL_STEPS) + ': ' + STEP_NAMES[step];
  }

  function goToStep(next) {
    if (busy || next === currentStep || next < 2 || next > TOTAL_STEPS) return;
    if (locationSuggest) locationSuggest.close();
    busy = true;

    var from = panelOf(currentStep);
    var to = panelOf(next);
    var direction = next > currentStep ? 1 : -1;
    currentStep = next;

    updateStepper(next);
    announce(next);

    if (!animate) {
      from.hidden = true;
      to.hidden = false;
      busy = false;
      scrollToTop();
      return;
    }

    gsap.timeline({
      onComplete: function () {
        busy = false;
        scrollToTop();
      }
    })
      .to(from, {
        x: -40 * direction,
        autoAlpha: 0,
        duration: 0.32,
        ease: 'power2.in',
        onComplete: function () {
          from.hidden = true;
          gsap.set(from, { clearProps: 'transform,opacity,visibility' });
        }
      })
      .add(function () {
        to.hidden = false;
        busy = false; // از این لحظه، تعامل با مرحلهٔ جدید آزاد است
      })
      .fromTo(to, { x: 40 * direction, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.5, ease: 'power3.out' })
      .fromTo($$('.card, .field, .summary__row, .radio-card, .success > *', to), {
        y: 18,
        autoAlpha: 0
      }, {
        y: 0,
        autoAlpha: 1,
        duration: 0.45,
        stagger: 0.05,
        clearProps: 'transform,opacity,visibility'
      }, '-=0.32');
  }

  function drawSuccessIcon() {
    if (!animate) return;
    var circle = $('.success__circle');
    var check = $('.success__check');
    if (!circle || !check || !circle.getTotalLength) return;

    var circleLength = circle.getTotalLength();
    var checkLength = check.getTotalLength();
    gsap.set(circle, { strokeDasharray: circleLength, strokeDashoffset: circleLength });
    gsap.set(check, { strokeDasharray: checkLength, strokeDashoffset: checkLength });
    var tl = gsap.timeline({ delay: 0.35 })
      .to(circle, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' })
      .to(check, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.out' }, '-=0.2');

    var badge = $('#order-status');
    if (badge) {
      tl.fromTo(badge, { scale: 0.7 }, { scale: 1, duration: 0.4, ease: 'back.out(3)', overwrite: 'auto' }, '-=0.1');
    }
  }

  /* ------------------------------------------------------------------
     اعتبارسنجی فرم
     ------------------------------------------------------------------ */
  var validators = {
    firstName: function (v) { return v.length >= 2 ? '' : 'لطفاً نام را وارد کنید'; },
    lastName: function (v) { return v.length >= 2 ? '' : 'لطفاً نام خانوادگی را وارد کنید'; },
    nationalId: function (v) {
      if (!v) return 'لطفاً کد ملی را وارد کنید';
      return /^\d{10}$/.test(v) ? '' : 'کد ملی باید ۱۰ رقم باشد';
    },
    phone: function (v) {
      if (!v) return 'لطفاً شماره تلفن را وارد کنید';
      return /^09\d{9}$/.test(v) ? '' : 'شماره تلفن باید ۱۱ رقم باشد و با ۰۹ شروع شود';
    },
    province: function (v) {
      if (!v) return 'لطفاً استان را وارد کنید';
      return !locationSuggest || locationSuggest.isProvince(v) ? '' : 'لطفاً استان را از فهرست پیشنهادها انتخاب کنید';
    },
    city: function (v) { return v ? '' : 'لطفاً شهر را وارد کنید'; },
    address: function (v) { return v.length >= 4 ? '' : 'لطفاً آدرس را وارد کنید'; },
    postalCode: function (v) {
      if (!v) return 'لطفاً کد پستی را وارد کنید';
      return /^\d{10}$/.test(v) ? '' : 'کد پستی باید ۱۰ رقم باشد';
    }
  };

  function validateField(input) {
    var validate = validators[input.name];
    if (!validate) return true;

    var message = validate(input.value.trim());
    var error = doc.getElementById(input.id + '-error');

    if (message) {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', error.id);
      if (error.textContent !== message) {
        error.textContent = message;
        if (animate) {
          gsap.fromTo(error, { opacity: 0, x: 8 }, { opacity: 1, x: 0, duration: 0.3, ease: 'power2.out', overwrite: true });
        }
      }
      return false;
    }

    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    error.textContent = '';
    return true;
  }

  function clearFieldError(input) {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    var error = doc.getElementById(input.id + '-error');
    if (error) error.textContent = '';
  }

  function clearErrors() {
    $$('.input', form).forEach(clearFieldError);
  }

  function shake(element) {
    if (!animate) return;
    gsap.fromTo(element, { x: -8 }, { x: 0, duration: 0.55, ease: 'elastic.out(1.2, 0.3)', overwrite: true });
  }

  function fillSummary() {
    var data = new FormData(form);
    var fullName = (data.get('firstName') || '') + ' ' + (data.get('lastName') || '');
    var address = [data.get('province'), data.get('city'), data.get('address')]
      .map(function (part) { return String(part || '').trim(); })
      .filter(Boolean)
      .join('، ');

    $('[data-summary="fullName"]').textContent = fullName.trim();
    $('[data-summary="phone"]').textContent = toEnglishDigits(data.get('phone') || '');
    $('[data-summary="address"]').textContent = address;
    $('[data-summary="postalCode"]').textContent = toEnglishDigits(data.get('postalCode') || '');
  }

  /* ------------------------------------------------------------------
     رویدادها
     ------------------------------------------------------------------ */
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (currentStep !== 2 || busy) return;

    var invalid = $$('.input', panelOf(2)).filter(function (input) {
      return !validateField(input);
    });

    if (invalid.length) {
      invalid.forEach(shake);
      invalid[0].focus({ preventScroll: true });
      invalid[0].scrollIntoView({ behavior: animate ? 'smooth' : 'auto', block: 'center' });
      return;
    }

    fillSummary();
    withLoading(continueBtn, function () { goToStep(3); });
  });

  form.addEventListener('input', function (event) {
    var input = event.target;
    if (!input.classList || !input.classList.contains('input')) return;

    if (input.hasAttribute('data-numeric')) {
      var max = input.maxLength > 0 ? input.maxLength : 20;
      var clean = toEnglishDigits(input.value).replace(/\D/g, '').slice(0, max);
      if (clean !== input.value) input.value = clean;
    }

    if (input.getAttribute('aria-invalid') === 'true') validateField(input);
  });

  form.addEventListener('focusin', function (event) {
    var input = event.target.closest ? event.target.closest('.input') : null;
    if (!input || !animate) return;
    var label = $('.label', input.closest('.field'));
    gsap.to(label, { color: '#a5b4fc', duration: 0.25, overwrite: 'auto' });
  });

  form.addEventListener('focusout', function (event) {
    var input = event.target.closest ? event.target.closest('.input') : null;
    if (!input || !animate) return;
    var label = $('.label', input.closest('.field'));
    gsap.to(label, { color: '#ffffff', duration: 0.3, overwrite: 'auto' });
  });

  function syncRadioCards() {
    radioCards.forEach(function (card) {
      var selected = $('input', card).checked;
      card.classList.toggle('is-selected', selected);
      var dot = $('.radio-card__dot', card);
      if (animate && dot) gsap.set(dot, { scale: selected ? 1 : 0 });
    });
  }

  radioCards.forEach(function (card) {
    var input = $('input', card);
    input.addEventListener('change', function () {
      radioCards.forEach(function (item) {
        var selected = $('input', item).checked;
        item.classList.toggle('is-selected', selected);
        var dot = $('.radio-card__dot', item);
        if (animate && dot) {
          gsap.to(dot, {
            scale: selected ? 1 : 0,
            duration: selected ? 0.35 : 0.2,
            ease: selected ? 'back.out(3)' : 'power2.in',
            overwrite: 'auto'
          });
        }
      });
      if (animate) {
        gsap.fromTo(card, { scale: 0.98 }, { scale: 1, duration: 0.35, ease: 'back.out(2.5)', overwrite: 'auto' });
      }
    });

    if (animate) {
      card.addEventListener('mouseenter', function () {
        gsap.to(card, { y: -2, duration: 0.25, ease: 'power2.out', overwrite: 'auto' });
      });
      card.addEventListener('mouseleave', function () {
        gsap.to(card, { y: 0, duration: 0.3, ease: 'power2.out', overwrite: 'auto' });
      });
    }
  });

  payBtn.addEventListener('click', function () {
    if (busy) return;
    var method = $('input[name="payMethod"]:checked', form);
    var isCod = method && method.value === 'cod';
    $('#order-method').textContent = isCod ? 'پرداخت در محل' : 'پرداخت اینترنتی';
    $('#order-number').textContent = toPersianDigits(Math.floor(100000 + Math.random() * 900000));

    var status = $('#order-status');
    if (status) {
      status.textContent = isCod ? 'پرداخت هنگام تحویل' : 'پرداخت موفق';
      status.classList.toggle('badge--success', !isCod);
      status.classList.toggle('badge--muted', isCod);
    }
    withLoading(payBtn, function () {
      goToStep(4);
      drawSuccessIcon();
    });
  });

  $$('[data-back]').forEach(function (button) {
    button.addEventListener('click', function () { goToStep(2); });
  });

  restartBtn.addEventListener('click', function () {
    form.reset();
    clearErrors();
    if (locationSuggest) locationSuggest.reset();
    syncRadioCards();
    goToStep(2);
  });

  /* ------------------------------------------------------------------
     شروع
     ------------------------------------------------------------------ */
  bindButton(continueBtn);
  bindButton(payBtn);
  bindButton(restartBtn);
  $$('[data-back]').forEach(bindButton);

  // پیشنهاد استان و شهر (اگر داده‌ها بارگذاری نشده باشند، فیلدها متنی معمولی می‌مانند)
  if (locationSuggest) {
    locationSuggest.init({
      onChange: function (input) {
        if (input.getAttribute('aria-invalid') === 'true') validateField(input);
      },
      clearError: clearFieldError
    });
  }

  var fontsReady = doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve();
  Promise.race([
    fontsReady,
    new Promise(function (resolve) { window.setTimeout(resolve, 600); })
  ]).then(runIntro, runIntro);
})();
