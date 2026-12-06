/*!
 * تسویه حساب — تعامل فرم و انیمیشن‌ها با GSAP
 * نوار مراحل، Separator، شمارش مبالغ، اورب‌های پس‌زمینه و اورلی موفقیت
 * (اجزای port شده از pay-cloth2)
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

  /* متادیتای هر روش پرداخت: متن خلاصهٔ سفارش، برچسب و پیام اورلی */
  var PAY_METHODS = {
    online: {
      label: 'پرداخت اینترنتی',
      status: 'پرداخت موفق',
      success: true,
      overlay: 'مبلغ ۱٬۴۸۰٬۰۰۰ تومان از طریق درگاه امن بانکی دریافت شد.'
    },
    cod: {
      label: 'پرداخت در محل',
      status: 'پرداخت هنگام تحویل',
      success: false,
      overlay: 'پرداخت هنگام تحویل انجام می‌شود؛ نقدی یا با کارت‌خوان.'
    },
    installment: {
      label: 'پرداخت قسطی — ۴ قسط ۳۷۰٬۰۰۰ تومان',
      status: 'پرداخت قسطی فعال شد',
      success: false,
      overlay: 'سفارش شما ثبت شد؛ پرداخت در ۴ قسط ماهانهٔ ۳۷۰٬۰۰۰ تومان و بدون کارمزد.'
    },
    eom: {
      label: 'پرداخت سر ماه — تسویه ۳۰ آذر ۱۴۰۵',
      status: 'تسویه پایان ماه',
      success: false,
      overlay: 'سفارش شما ثبت شد؛ مبلغ تا پایان آذر ۱۴۰۵ تسویه می‌شود.'
    }
  };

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
  var stepItems = $$('.step');
  var liveRegion = $('#step-live');
  var continueBtn = $('#continue-btn');
  var payBtn = $('#pay-btn');
  var restartBtn = $('#restart-btn');
  var backCartBtn = $('[data-back-to-cart]');
  var payOptions = $$('.pay-option');
  var overlay = $('#success-overlay');
  var overlayClose = $('#success-overlay-close');
  var overlayText = $('#success-overlay-text');
  var locationSuggest = window.LocationSuggest;

  var currentStep = 2;
  var busy = false;
  var activePulse = null; // نبض بی‌پایان دایرهٔ مرحلهٔ جاری
  var leaving = false; // هنگام خروج از صفحه (بازگشت به مرحلهٔ قبل) در حال حرکت است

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

  /* اعداد فارسی با جداکنندهٔ هزارگان */
  function faDigits(value) {
    return Math.round(value).toLocaleString('fa-IR');
  }

  function scrollToTop() {
    if (window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: animate ? 'smooth' : 'auto' });
    }
  }

  /* مقدار نهایی همهٔ مبالغ را بدون وابستگی به انیمیشن تنظیم می‌کند */
  function setCountValues(scope) {
    $$('[data-count]', scope || doc).forEach(function (el) {
      el.textContent = faDigits(Number(el.getAttribute('data-count')) || 0);
    });
  }

  function animateCounts(scope) {
    if (!animate) {
      setCountValues(scope);
      return;
    }
    $$('[data-count]', scope || doc).forEach(function (el, i) {
      var target = Number(el.getAttribute('data-count')) || 0;
      var state = { v: 0 };
      gsap.to(state, {
        v: target,
        duration: 1.4,
        delay: 0.2 + i * 0.12,
        ease: 'power2.out',
        onUpdate: function () { el.textContent = faDigits(state.v); },
        onComplete: function () { el.textContent = faDigits(target); }
      });
    });
  }

  /* رسم خطوط جداکنندهٔ یک پنل (از راست، در RTL) */
  function drawSeparators(panel, timeline, position, dotPosition) {
    var fills = $$('.separator-fill', panel);
    var dots = $$('.separator-dot', panel);
    if (fills.length) {
      timeline.fromTo(fills,
        { scaleX: 0 },
        { scaleX: 1, duration: 0.6, stagger: 0.12, ease: 'power3.inOut', transformOrigin: 'right center' },
        position);
    }
    if (dots.length) {
      timeline.fromTo(dots,
        { scale: 0, autoAlpha: 0 },
        { scale: 1, autoAlpha: 1, duration: 0.4, stagger: 0.12, ease: 'back.out(2.2)' },
        dotPosition);
    }
  }

  /* نبض دایرهٔ مرحلهٔ فعال */
  function startActivePulse() {
    if (activePulse) {
      activePulse.kill();
      activePulse = null;
    }
    if (!animate) return;
    var circle = $('.step.is-current .step-circle');
    if (!circle) return;
    activePulse = gsap.to(circle, {
      boxShadow: '0 0 0 10px rgba(99, 102, 241, 0.08), 0 12px 40px rgba(99, 102, 241, 0.6)',
      duration: 1.5,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut'
    });
  }

  /* اورب‌های شناور پس‌زمینه */
  function startOrbs() {
    if (!animate) return;
    gsap.to('.orb-1', {
      x: 70, y: 50, scale: 1.15,
      duration: 16, yoyo: true, repeat: -1, ease: 'sine.inOut'
    });
    gsap.to('.orb-2', {
      x: -60, y: -40, scale: 1.1,
      duration: 20, yoyo: true, repeat: -1, ease: 'sine.inOut'
    });
  }

  /* ------------------------------------------------------------------
     خروج از صفحه (مراحل نوار راهنما — همان رفتار pay-cloth3)
     ابتدا محتوای صفحه نرم محو می‌شود و بعد به مقصد می‌رویم؛ اگر مرورگر
     تاریخچه‌ای برای بازگشت نداشته باشد، صفحه به حالت اول برمی‌گردد.
     ------------------------------------------------------------------ */
  function restorePage() {
    leaving = false;
    if (!animate) return;
    gsap.to('.checkout > *:not(.sr-only)', {
      autoAlpha: 1,
      y: 0,
      duration: 0.4,
      ease: 'power2.out',
      clearProps: 'transform'
    });
  }

  function leavePage(url) {
    if (leaving) return;

    // اگر مقصدی تعیین نشده و تاریخچه‌ای هم برای بازگشت نیست، انیمیشن خروج اجرا نمی‌شود
    // تا صفحه بی‌دلیل محو و دوباره ظاهر نشود.
    if (!url && window.history.length <= 1) {
      if (liveRegion) {
        liveRegion.textContent = 'برای بازگشت به مرحله‌های قبل، از صفحهٔ قبلی وارد شوید.';
      }
      return;
    }

    leaving = true;

    function go() {
      if (url) {
        window.location.href = url;
      } else if (window.history.length > 1) {
        window.history.back();
      }
      // نگهبان: اگر بازگشت انجام نشد و هنوز در همین صفحه هستیم، ظاهر اولیه برمی‌گردد.
      window.setTimeout(restorePage, 900);
    }

    if (!animate) {
      go();
      return;
    }

    gsap.to('.checkout > *:not(.sr-only)', {
      y: -12,
      autoAlpha: 0,
      duration: 0.26,
      ease: 'power2.in',
      stagger: 0.03,
      onComplete: go
    });
  }

  /* ------------------------------------------------------------------
     انیمیشن ورود
     ------------------------------------------------------------------ */
  function runIntro() {
    startOrbs();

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

      // دکمهٔ «برگشت به سبد خرید»: از بالا می‌آید و فلشش از سمت راست (جهت بازگشت در RTL) سُر می‌خورد.
      tl.fromTo('.back-cart', { y: -14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.42, ease: 'back.out(1.7)' })
        .fromTo('.back-cart .button__icon', { x: 12, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.45, ease: 'power3.out' }, '-=0.3')
        .fromTo('.checkout__title', { y: -20, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5 }, '-=0.32')
        .fromTo('.checkout__subtitle', { y: -12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45 }, '-=0.38')
        // رسم خط جداکنندهٔ زیر عنوان سربرگ (از راست، در RTL)
        .fromTo('.checkout__header .separator-fill', { scaleX: 0 }, { scaleX: 1, duration: 0.65, ease: 'power3.inOut', transformOrigin: 'right center' }, '-=0.3')
        .fromTo('.checkout__header .separator-dot', { scale: 0, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.45, ease: 'back.out(2.2)' }, '-=0.25')
        .fromTo('.step-node, .step-label', { y: 18, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.08, ease: 'back.out(1.6)' }, '-=0.5')
        // پر شدن خط اتصال مراحلِ انجام‌شده/فعلی (از راست، در RTL)
        .fromTo('.step.is-done .step-link-fill, .step.is-current .step-link-fill', { scaleX: 0 }, { scaleX: 1, duration: 0.55, stagger: 0.14, ease: 'power2.inOut', transformOrigin: 'right center' }, '-=0.4')
        .fromTo('.step-panel[data-step="2"] .card', { y: 34, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.55, stagger: 0.12 }, '-=0.35')
        .fromTo('.step-panel[data-step="2"] .field', { x: 22, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.4, stagger: 0.035 }, '-=0.37');

      drawSeparators($('.step-panel[data-step="2"]'), tl, '-=0.4', '-=0.35');

      tl.fromTo('#continue-btn', { y: 18, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45 }, '-=0.35')
        .add(function () { sheen(continueBtn); }, '-=0.1');
    } catch (error) {
      root.classList.remove('js-anim');
    }

    startActivePulse();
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

  /* ------------------------------------------------------------------
     دکمهٔ «برگشت به سبد خرید» — shadcn Button + انیمیشن GSAP
     ------------------------------------------------------------------ */
  function bindBackToCart(button) {
    if (!button) return;

    var icon = $('.button__icon', button);
    var label = $('.button__label', button);
    var navigating = false;

    function arrowTo(x, duration, ease) {
      if (!animate || !icon) return;
      gsap.to(icon, { x: x, duration: duration, ease: ease, overwrite: 'auto' });
    }

    // هاور: دکمه کمی بزرگ می‌شود و فلش در جهت بازگشت (راست، در RTL) جلو می‌رود.
    button.addEventListener('mouseenter', function () {
      if (!animate || navigating) return;
      gsap.to(button, { scale: 1.03, duration: 0.25, ease: 'power2.out', overwrite: 'auto' });
      arrowTo(4, 0.3, 'power2.out');
      sheen(button);
    });

    button.addEventListener('mouseleave', function () {
      if (!animate || navigating) return;
      gsap.to(button, { scale: 1, duration: 0.3, ease: 'power2.out', overwrite: 'auto' });
      arrowTo(0, 0.35, 'power3.out');
    });

    // فوکوس با کیبورد هم همان حرکت فلش را نشان می‌دهد.
    button.addEventListener('focus', function () {
      if (!animate || navigating) return;
      arrowTo(4, 0.3, 'power2.out');
    });

    button.addEventListener('blur', function () {
      if (!animate || navigating) return;
      arrowTo(0, 0.35, 'power3.out');
    });

    button.addEventListener('pointerdown', function () {
      if (!animate || navigating) return;
      gsap.to(button, { scale: 0.96, duration: 0.1, ease: 'power2.out', overwrite: 'auto' });
      arrowTo(8, 0.12, 'power2.out');
    });

    function goBack() {
      var cartUrl = button.getAttribute('data-cart-url');
      if (cartUrl) {
        window.location.href = cartUrl;
        return;
      }
      if (window.history.length > 1) {
        window.history.back();
        return;
      }
      // در نمایش مستقل و بدون تاریخچه، دکمه به حالت اول برمی‌گردد.
      navigating = false;
      if (animate) {
        gsap.to(button, { scale: 1, autoAlpha: 1, y: 0, duration: 0.4, ease: 'power3.out', overwrite: 'auto' });
        gsap.to(label, { x: 0, autoAlpha: 1, duration: 0.3, ease: 'power2.out', overwrite: 'auto' });
        gsap.fromTo(icon, { x: 14, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.45, ease: 'back.out(2)', overwrite: 'auto' });
      }
    }

    button.addEventListener('click', function (event) {
      if (navigating) {
        event.preventDefault();
        return;
      }
      navigating = true;

      if (!animate) {
        goBack();
        return;
      }

      // خروج: فلش در جهت بازگشت می‌رود، سپس کل دکمه بالا محو می‌شود.
      gsap.timeline({ onComplete: goBack })
        .to(icon, { x: 18, autoAlpha: 0, duration: 0.24, ease: 'power2.in' }, 0)
        .to(label, { x: 6, autoAlpha: 0, duration: 0.22, ease: 'power2.in' }, 0.02)
        .to(button, { scale: 0.94, y: -6, duration: 0.24, ease: 'power2.in' }, 0.04)
        .to(button, { autoAlpha: 0, duration: 0.2, ease: 'power1.in' }, 0.24);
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
      item.classList.toggle('is-done', n < step);
      item.classList.toggle('is-current', n === step);

      // مرحلهٔ جاری قابل کلیک نیست و هدفش به یک span غیرفعال تبدیل می‌شود؛
      // مرحله‌های انجام‌شده دکمهٔ کامل و کلیک‌پذیرند (مثل pay-cloth3).
      var target = $('.step-target', item);
      if (target) {
        if (n === step) {
          target.classList.add('step-target--static');
          target.setAttribute('aria-disabled', 'true');
          target.setAttribute('tabindex', '-1');
        } else {
          target.classList.remove('step-target--static');
          target.removeAttribute('aria-disabled');
          // مرحله‌های آینده هنوز مقصدی برای بازگشت ندارند؛ از پیمایش با Tab بیرون می‌مانند.
          if (n > step) target.setAttribute('tabindex', '-1');
          else target.removeAttribute('tabindex');
        }
      }

      if (n === step) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });

    // پر شدن خط‌های اتصال با transition همین لحظه و از طریق CSS انجام می‌شود
    startActivePulse();
  }

  function announce(step) {
    if (!liveRegion) return;
    liveRegion.textContent = 'مرحلهٔ ' + toPersianDigits(step) + ' از ' + toPersianDigits(TOTAL_STEPS) + ': ' + STEP_NAMES[step];
  }

  /* اعلام متن آزاد (مثل «بازگشت به مرحلهٔ …») برای صفحه‌خوان‌ها */
  function say(text) {
    if (liveRegion) liveRegion.textContent = text;
  }

  /* ------------------------------------------------------------------
     نوار مراحل: کلیک روی مرحله‌های انجام‌شده به صفحهٔ گذشته برمی‌گردد
     (همان رفتار pay-cloth3: کل دایره + برچسب یک دکمه است)
     راهنما در سطح nav و یک‌بار bind می‌شود، چون updateStepper خود عنصرها را
     جابه‌جا می‌کند و شنوندهٔ مستقیم روی هر مرحله از بین می‌رفت.
     ------------------------------------------------------------------ */
  function bindStepper() {
    var stepper = $('.stepper');
    if (!stepper) return;

    stepper.addEventListener('click', function (event) {
      var button = event.target.closest ? event.target.closest('[data-step-target]') : null;
      if (!button || !stepper.contains(button)) return;
      event.preventDefault();

      // هنگام خروج از صفحه یا وقتی اورلی موفقیت باز است، بازگشت مرحله فعال نمی‌شود.
      if (leaving || (overlay && !overlay.hidden)) return;

      var target = Number(button.getAttribute('data-step-target'));
      var label = $('.step-label', button);
      var name = label ? label.textContent.trim() : '';
      var url = button.getAttribute('data-step-url') || '';

      // مرحلهٔ جاری مقصد نیست؛ مرحله‌های بعدی هم تا رسیدن به آن‌ها کلیک‌پذیر نمی‌شوند.
      if (target === currentStep || target > currentStep) return;

      if (name) say('بازگشت به مرحلهٔ ' + name);
      leavePage(url);
    });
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
      setCountValues(to);
      scrollToTop();
      return;
    }

    var tl = gsap.timeline({
      onComplete: function () {
        busy = false;
        scrollToTop();
      }
    });

    tl.to(from, {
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
      })
      .fromTo(to, { x: 40 * direction, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.5, ease: 'power3.out' })
      .fromTo($$('.card, .field, .summary__row, .pay-option, .success > *', to), {
        y: 18,
        autoAlpha: 0
      }, {
        y: 0,
        autoAlpha: 1,
        duration: 0.45,
        stagger: 0.05,
        clearProps: 'transform,opacity,visibility'
      }, '-=0.32');

    drawSeparators(to, tl, '-=0.4', '-=0.22');
    tl.add(function () { animateCounts(to); }, '-=0.6');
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
     اورلی موفقیت پرداخت
     ------------------------------------------------------------------ */
  function spawnParticles() {
    if (!animate) return;
    var holder = $('.particles', overlay);
    if (!holder) return;
    holder.innerHTML = '';
    var colors = ['#818cf8', '#a5b4fc', '#6366f1', '#c7d2fe', '#4f46e5'];

    for (var i = 0; i < 16; i++) {
      var particle = doc.createElement('span');
      particle.style.background = colors[i % colors.length];
      holder.appendChild(particle);

      var angle = (i / 16) * Math.PI * 2 + Math.random() * 0.4;
      var distance = 60 + Math.random() * 70;

      gsap.fromTo(particle,
        { x: 0, y: 0, scale: 1, autoAlpha: 1 },
        {
          x: Math.cos(angle) * distance,
          y: Math.sin(angle) * distance - 18,
          scale: 0.2,
          autoAlpha: 0,
          duration: 1 + Math.random() * 0.6,
          delay: 0.05 + Math.random() * 0.1,
          ease: 'power2.out'
        }
      );
    }
  }

  function showSuccessOverlay(meta) {
    if (overlayText) overlayText.textContent = meta.overlay;
    overlay.hidden = false;
    doc.body.style.overflow = 'hidden';

    var checkCircle = $('.check-circle', overlay);
    var checkMark = $('.check-mark', overlay);

    if (animate && checkCircle && checkMark && checkCircle.getTotalLength) {
      var circleLength = checkCircle.getTotalLength();
      var markLength = checkMark.getTotalLength();

      gsap.set(checkCircle, { strokeDasharray: circleLength, strokeDashoffset: circleLength });
      gsap.set(checkMark, { strokeDasharray: markLength, strokeDashoffset: markLength });

      var tl = gsap.timeline()
        .fromTo(overlay, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 })
        .fromTo($('.success-card', overlay),
          { y: 30, scale: 0.85, autoAlpha: 0 },
          { y: 0, scale: 1, autoAlpha: 1, duration: 0.55, ease: 'back.out(1.6)' })
        .to(checkCircle, { strokeDashoffset: 0, duration: 0.6, ease: 'power2.inOut' }, '-=0.15')
        .to(checkMark, { strokeDashoffset: 0, duration: 0.4, ease: 'power2.out' }, '-=0.15')
        .fromTo($('.separator-fill', overlay),
          { scaleX: 0 },
          { scaleX: 1, duration: 0.5, ease: 'power3.inOut', transformOrigin: 'right center' },
          '-=0.1')
        .fromTo($('.separator-dot', overlay),
          { scale: 0, autoAlpha: 0 },
          { scale: 1, autoAlpha: 1, duration: 0.4, ease: 'back.out(2.2)' },
          '-=0.15')
        .add(spawnParticles);
    }

    if (overlayClose) overlayClose.focus();
  }

  function hideSuccessOverlay() {
    if (overlay.hidden) return;

    var finish = function () {
      overlay.hidden = true;
      doc.body.style.overflow = '';
      // نمایش مرحلهٔ تأیید سفارش
      goToStep(4);
      // پنل تأیید پس از حدود ۰٫۳۲ ثانیه از حالت پنهان خارج می‌شود؛ سپس تیک رسم و فوکوس منتقل می‌شود
      window.setTimeout(function () {
        drawSuccessIcon();
        if (restartBtn) restartBtn.focus({ preventScroll: true });
      }, reducedMotion ? 50 : 450);
    };

    if (animate) {
      var card = $('.success-card', overlay);
      gsap.to(card, { y: 20, scale: 0.9, autoAlpha: 0, duration: 0.3, ease: 'power2.in' });
      gsap.to(overlay, {
        autoAlpha: 0,
        duration: 0.3,
        delay: 0.08,
        onComplete: function () {
          finish();
          gsap.set([overlay, card], { clearProps: 'all' });
        }
      });
    } else {
      finish();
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

  function syncPayOptions() {
    payOptions.forEach(function (option) {
      var input = $('input', option);
      option.classList.toggle('is-selected', input.checked);
    });
  }

  payOptions.forEach(function (option) {
    var input = $('input', option);

    input.addEventListener('change', function () {
      syncPayOptions();
      if (animate && input.checked) {
        gsap.fromTo(option,
          { scale: 0.975 },
          { scale: 1, duration: 0.7, ease: 'elastic.out(1.1, 0.5)', overwrite: true }
        );
      }
    });

    if (animate) {
      option.addEventListener('mouseenter', function () {
        gsap.to(option, { y: -2, duration: 0.25, ease: 'power2.out', overwrite: 'auto' });
      });
      option.addEventListener('mouseleave', function () {
        gsap.to(option, { y: 0, duration: 0.3, ease: 'power2.out', overwrite: 'auto' });
      });
    }
  });

  payBtn.addEventListener('click', function () {
    if (busy) return;
    var methodInput = $('input[name="payMethod"]:checked', form);
    var method = methodInput ? methodInput.value : 'online';
    var meta = PAY_METHODS[method] || PAY_METHODS.online;

    $('#order-method').textContent = meta.label;
    $('#order-number').textContent = toPersianDigits(Math.floor(100000 + Math.random() * 900000));

    var status = $('#order-status');
    if (status) {
      status.textContent = meta.status;
      status.classList.toggle('badge--success', meta.success);
      status.classList.toggle('badge--muted', !meta.success);
    }

    withLoading(payBtn, function () {
      showSuccessOverlay(meta);
    });
  });

  // نوار راهنما: دقیقاً مثل pay-cloth3، مرحله‌های انجام‌شده به صفحهٔ گذشته برمی‌گردند.
  bindStepper();

  $$('[data-back]').forEach(function (button) {
    button.addEventListener('click', function () { goToStep(2); });
  });

  if (overlayClose) {
    overlayClose.addEventListener('click', hideSuccessOverlay);
  }
  if (overlay) {
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) hideSuccessOverlay();
    });
    doc.defaultView.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && overlay && !overlay.hidden) hideSuccessOverlay();
    });
  }

  restartBtn.addEventListener('click', function () {
    form.reset();
    clearErrors();
    if (locationSuggest) locationSuggest.reset();
    syncPayOptions();
    goToStep(2);
  });

  /* ------------------------------------------------------------------
     شروع
     ------------------------------------------------------------------ */
  bindButton(continueBtn);
  bindButton(payBtn);
  bindButton(restartBtn);
  bindBackToCart(backCartBtn);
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

  // مقادیر نهایی مبالغ را تنظیم و وضعیت گزینهٔ پیش‌فرض پرداخت را همگام می‌کنیم
  setCountValues(doc);
  syncPayOptions();

  var fontsReady = doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve();
  Promise.race([
    fontsReady,
    new Promise(function (resolve) { window.setTimeout(resolve, 600); })
  ]).then(runIntro, runIntro);
})();
