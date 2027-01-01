import { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform
} from 'framer-motion';

import { menuCategories, reviews, storyImages } from './menuData.js';
import frameManifest from 'virtual:roast-ritual-frame-manifest';

const scrollTo = (id) =>
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

const frameUrl = (folder, filename) =>
  `/${encodeURIComponent(folder)}/${encodeURIComponent(filename)}`;

// ========================================
// FRAME CANVAS - PROGRESSIVE PLAYBACK
// ========================================

// Shared first-frame cache for faster startup
const firstFrameCache = new Map();

function warmFirstFrame(folder, url) {
  if (firstFrameCache.has(folder)) {
    return firstFrameCache.get(folder);
  }

  const promise = new Promise((resolve) => {
    const image = new Image();
    image.decoding = 'async';

    image.onload = async () => {
      try {
        if (typeof image.decode === 'function') {
          await image.decode();
        }
      } catch {
        // Image can still be drawn after load.
      }

      resolve(
        image.naturalWidth && image.naturalHeight
          ? image
          : null
      );
    };

    image.onerror = () => resolve(null);
    image.src = url;
  });

  firstFrameCache.set(folder, promise);

  promise.then((image) => {
    if (!image && firstFrameCache.get(folder) === promise) {
      firstFrameCache.delete(folder);
    }
  });

  return promise;
}

function FrameCanvas({ folder, fps = 12, fallback }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Transparent canvas allows the poster to remain visible
    // until the first animation frame is drawn.
    const context = canvas.getContext('2d', {
      alpha: true
    });

    if (!context) return;

    const frameFiles = frameManifest[folder] ?? [];

    const urls = frameFiles.map((filename) =>
      frameUrl(folder, filename)
    );

    if (urls.length === 0) return;

    const frameDuration = 1000 / Math.max(1, fps);

    const images = new Array(urls.length);
    const loadPromises = new Array(urls.length);

    let frameIndex = 0;
    let previousTime = null;
    let elapsed = 0;
    let animationId = 0;

    let visible = false;
    let running = false;
    let disposed = false;
    let preloadStarted = false;

    // ------------------------------------
    // DRAW FRAME
    // ------------------------------------

    const draw = (index) => {
      const image = images[index];

      if (
        disposed ||
        !canvas.isConnected ||
        !image?.naturalWidth ||
        !image?.naturalHeight
      ) {
        return;
      }

      const scale = Math.max(
        canvas.width / image.naturalWidth,
        canvas.height / image.naturalHeight
      );

      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;

      context.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
      );

      context.drawImage(
        image,
        (canvas.width - width) / 2,
        (canvas.height - height) / 2,
        width,
        height
      );
    };

    // ------------------------------------
    // LOAD FRAME
    // ------------------------------------

    const loadFrame = (index) => {
      if (loadPromises[index]) {
        return loadPromises[index];
      }

      // Reuse the already-warmed first frame.
      if (index === 0) {
        const promise = warmFirstFrame(folder, urls[0]).then(
          (image) => {
            if (disposed || !image) return false;

            images[0] = image;
            return true;
          }
        );

        loadPromises[0] = promise;
        return promise;
      }

      loadPromises[index] = new Promise((resolve) => {
        let attempts = 0;

        const request = () => {
          if (disposed) {
            resolve(false);
            return;
          }

          attempts += 1;

          const image = new Image();
          image.decoding = 'async';

          image.onload = async () => {
            try {
              if (typeof image.decode === 'function') {
                await image.decode();
              }
            } catch {
              // Continue if browser already loaded the image.
            }

            if (disposed) {
              resolve(false);
              return;
            }

            if (
              image.naturalWidth > 0 &&
              image.naturalHeight > 0
            ) {
              images[index] = image;
              resolve(true);
            } else if (attempts < 3) {
              window.setTimeout(
                request,
                attempts * 250
              );
            } else {
              resolve(false);
            }
          };

          image.onerror = () => {
            if (attempts < 3 && !disposed) {
              window.setTimeout(
                request,
                attempts * 250
              );
            } else {
              resolve(false);
            }
          };

          image.src = urls[index];
        };

        request();
      });

      return loadPromises[index];
    };

    // ------------------------------------
    // BACKGROUND PRELOADING
    // ------------------------------------

    const preloadRemainingFrames = async () => {
      if (preloadStarted || disposed) return;

      preloadStarted = true;

      const batchSize = 8;

      // First frame is handled separately.
      for (
        let start = 1;
        start < urls.length && !disposed;
        start += batchSize
      ) {
        const batch = [];

        const end = Math.min(
          start + batchSize,
          urls.length
        );

        for (let index = start; index < end; index += 1) {
          batch.push(loadFrame(index));
        }

        await Promise.all(batch);
      }
    };

    // ------------------------------------
    // PLAYBACK
    // ------------------------------------

    const tick = (time) => {
      if (!running || disposed) return;

      if (previousTime !== null) {
        elapsed += Math.max(
          0,
          time - previousTime
        );
      }

      previousTime = time;

      while (elapsed >= frameDuration) {
        const nextIndex = (frameIndex + 1) % urls.length;

        // Do not skip frames or show a blank frame.
        // Hold the current frame until the next one is ready.
        if (!images[nextIndex]) {
          elapsed = Math.min(elapsed, frameDuration);
          break;
        }

        elapsed -= frameDuration;
        frameIndex = nextIndex;

        draw(frameIndex);
      }

      animationId =
        window.requestAnimationFrame(tick);
    };

    // ------------------------------------
    // START PLAYBACK
    // ------------------------------------

    const startPlayback = () => {
      if (
        disposed ||
        !visible ||
        running ||
        !images[0]
      ) {
        return;
      }

      draw(frameIndex);

      if (
        window.matchMedia(
          '(prefers-reduced-motion: reduce)'
        ).matches
      ) {
        return;
      }

      running = true;
      previousTime = null;

      animationId =
        window.requestAnimationFrame(tick);
    };

    // ------------------------------------
    // STOP PLAYBACK
    // ------------------------------------

    const stopPlayback = () => {
      if (!running) return;

      running = false;

      if (animationId) {
        window.cancelAnimationFrame(animationId);
      }

      animationId = 0;
      previousTime = null;
    };

    // ------------------------------------
    // FIRST FRAME - LOAD IMMEDIATELY
    // ------------------------------------

    const initialize = async () => {
      const ready = await loadFrame(0);

      if (!ready || disposed) return;

      // Display the first frame immediately.
      draw(0);

      // Start playback without waiting for all frames.
      if (visible) {
        startPlayback();
      }

      // Load remaining frames in the background.
      void preloadRemainingFrames();
    };

    // ------------------------------------
    // VISIBILITY OBSERVER
    // ------------------------------------

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;

        if (visible) {
          if (images[0]) {
            startPlayback();
          } else {
            void initialize();
          }
        } else {
          stopPlayback();
        }
      },
      {
        rootMargin: '700px 0px',
        threshold: 0.01
      }
    );

    observer.observe(canvas);

    // ------------------------------------
    // CLEANUP
    // ------------------------------------

    return () => {
      disposed = true;
      running = false;

      observer.disconnect();

      if (animationId) {
        window.cancelAnimationFrame(animationId);
      }
    };
  }, [folder, fps]);

  return (
    <div className="frame-stage">
      <img
        className="frame-poster"
        src={fallback}
        alt=""
        aria-hidden="true"
        loading="eager"
        fetchPriority="high"
        decoding="async"
      />

      <canvas
        ref={canvasRef}
        className="frame-canvas"
        width="1280"
        height="720"
        aria-label={`${folder} cinematic frame sequence`}
      />

      <span
        className="frame-grain"
        aria-hidden="true"
      />
    </div>
  );
}

// ========================================
// NAVBAR
// ========================================

function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () =>
      setScrolled(window.scrollY > 50);

    window.addEventListener(
      'scroll',
      onScroll,
      { passive: true }
    );

    onScroll();

    return () =>
      window.removeEventListener(
        'scroll',
        onScroll
      );
  }, []);

  const links = [
    ['Home', 'home'],
    ['Our Story', 'story'],
    ['Menu', 'menu'],
    ['Reviews', 'reviews'],
    ['Contact', 'contact']
  ];

  return (
    <header
      className={`site-nav ${
        scrolled ? 'is-scrolled' : ''
      } ${open ? 'menu-open' : ''}`}
    >
      <a
        className="wordmark"
        href="#home"
        onClick={() => setOpen(false)}
        aria-label="Roast and Ritual home"
      >
        ROAST <span>&</span> RITUAL
      </a>

      <button
        className="mobile-toggle"
        type="button"
        aria-label={
          open
            ? 'Close navigation'
            : 'Open navigation'
        }
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <i />
        <i />
      </button>

      <nav
        className="nav-links"
        aria-label="Main navigation"
      >
        {links.map(([label, id]) => (
          <a
            href={`#${id}`}
            key={id}
            onClick={() => setOpen(false)}
          >
            {label}
          </a>
        ))}
      </nav>

      <a
        className="nav-cta"
        href="#menu"
        onClick={() => setOpen(false)}
      >
        Explore the menu <span>↗</span>
      </a>
    </header>
  );
}

// ========================================
// HERO
// ========================================

function Hero() {
  return (
    <section
      className="hero"
      id="home"
      aria-label="Roast and Ritual coffee"
    >
      <FrameCanvas
        folder="coffee beans"
        fps={20}
        fallback={frameUrl(
          'coffee beans',
          frameManifest['coffee beans']?.[0] ??
            'frame_000001.jpg'
        )}
      />

      <div className="hero-shade" />

      <div className="hero-content">
        <p className="eyebrow hero-eyebrow">
          A MOMENT, MADE YOURS
        </p>

        <h1 className="hero-title">
          <span>ROAST</span>
          <em>&amp;</em>
          <span>RITUAL</span>
        </h1>

        <p className="hero-tagline">
          Every Cup, A Beautiful Ritual.
        </p>

        <a
          className="round-link"
          href="#story"
          aria-label="Discover our story"
        >
          <span>
            Discover<br />
            our story
          </span>
          <b>↓</b>
        </a>
      </div>

      <div className="hero-meta">
        <span>
          CRAFTED SLOWLY · SAVOURED FULLY
        </span>
        <span>01 — 04</span>
      </div>
    </section>
  );
}

// ========================================
// STORY
// ========================================

function Story() {
  const storyRef = useRef(null);

  const { scrollYProgress } = useScroll({
    target: storyRef,
    offset: ['start end', 'end start']
  });

  const photoOneY = useTransform(
    scrollYProgress,
    [0, 1],
    [16, -16]
  );

  const photoTwoY = useTransform(
    scrollYProgress,
    [0, 1],
    [-12, 12]
  );

  const photoThreeY = useTransform(
    scrollYProgress,
    [0, 1],
    [12, -12]
  );

  const prefersReducedMotion = useReducedMotion();

  const parallaxOffsets = prefersReducedMotion
    ? [0, 0, 0]
    : [photoOneY, photoTwoY, photoThreeY];

  return (
    <section
      className="story-section section-cream"
      id="story"
      ref={storyRef}
    >
      <div className="section-shell">
        <div className="story-heading reveal">
          <p className="eyebrow">
            A SMALL PAUSE IN A LOUD WORLD
          </p>

          <h2>
            MORE THAN<br />
            JUST <em>COFFEE.</em>
          </h2>

          <p className="story-copy">
            At Roast &amp; Ritual, coffee is more
            than a drink. It is an experience
            shaped by carefully selected beans,
            thoughtful brewing and a passion for
            exceptional flavours. Every cup
            invites you to slow down, savour the
            moment and enjoy the ritual.
          </p>

          <a className="text-link" href="#menu">
            Find your ritual <span>↗</span>
          </a>
        </div>

        <div className="story-gallery">
          {storyImages.map((image, index) => (
            <motion.figure
              className={`story-photo story-photo-${
                index + 1
              } reveal`}
              style={{
                y: parallaxOffsets[index]
              }}
              key={image.src}
            >
              <img
                src={image.src}
                alt={image.alt}
                loading="lazy"
              />

              <figcaption>
                <span>0{index + 1}</span>
                {image.caption}
              </figcaption>
            </motion.figure>
          ))}

          <span
            className="story-seal"
            aria-hidden="true"
          >
            SLOW<br />
            IS A<br />
            BEAUTIFUL<br />
            THING
          </span>
        </div>
      </div>
    </section>
  );
}

// ========================================
// PRODUCT CARD
// ========================================

function ProductCard({ product, index }) {
  return (
    <article
      className="product-card reveal"
      style={{
        '--delay': `${index * 110}ms`
      }}
    >
      <div className="product-image">
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
        />
      </div>

      <div className="product-copy">
        <div className="product-title-row">
          <h3>{product.name}</h3>

          <span className="product-price">
            {product.price}
          </span>
        </div>

        <p>{product.description}</p>
      </div>

      <span className="product-index">
        0{index + 1}
      </span>
    </article>
  );
}

// ========================================
// MENU ANIMATION
// ========================================

const menuSpreadVariants = {
  enter: (movement) => ({
    x: movement > 0 ? '7%' : '-7%',
    opacity: 0.35
  }),

  center: {
    x: '0%',
    opacity: 1
  },

  exit: (movement) => ({
    x: movement > 0 ? '-7%' : '7%',
    opacity: 0.35
  })
};

// ========================================
// MENU SPREAD
// ========================================

function MenuSpread({
  category,
  direction,
  current,
  onPrevious,
  onNext,
  onNextSection
}) {
  const isMobile =
    typeof window !== 'undefined' &&
    window.matchMedia('(max-width: 760px)').matches;

  return (
    <motion.article
      className="menu-spread"
      custom={direction}
      variants={menuSpreadVariants}
      initial="enter"
      animate="center"
      exit="exit"
      transition={{
        duration: isMobile ? 0.28 : 0.72,
        ease: [0.22, 0.75, 0.22, 1]
      }}
    >
      <div
        className="menu-visual"
        id={`menu-video-${category.id}`}
      >
        <FrameCanvas
          folder={category.folder}
          fps={category.fps}
          fallback={frameUrl(
            category.folder,
            frameManifest[category.folder]?.[0] ?? ''
          )}
        />

        <div className="visual-gradient" />

        <div className="visual-caption">
          <span>ROAST &amp; RITUAL</span>

          <span>
            {category.eyebrow.split('·')[1]?.trim() ||
              'MADE WITH CARE'}
          </span>
        </div>

        <span
          className="visual-mark"
          aria-hidden="true"
        >
          R<span>&</span>R
        </span>
      </div>

      <div className="menu-listing">
        <div className="category-heading reveal">
          <p className="eyebrow">
            {category.eyebrow}
          </p>

          <h2>{category.title}</h2>

          <p className="category-subtitle">
            {category.subtitle}
          </p>
        </div>

        <div className="product-list">
          {category.products.map(
            (product, index) => (
              <ProductCard
                key={product.name}
                product={product}
                index={index}
              />
            )
          )}
        </div>

        <div className="category-controls">
          <button
            type="button"
            className="circle-control"
            onClick={onPrevious}
            disabled={current === 0}
            aria-label="Previous category"
          >
            ←
          </button>

          <span className="category-count">
            0{current + 1} <i /> 04
          </span>

          {current === menuCategories.length - 1 ? (
            <button
              type="button"
              className="next-section"
              onClick={onNextSection}
            >
              NEXT SECTION <span>↓</span>
            </button>
          ) : (
            <button
              type="button"
              className="next-category"
              onClick={onNext}
            >
              NEXT CATEGORY <span>→</span>
            </button>
          )}
        </div>
      </div>
    </motion.article>
  );
}

// ========================================
// MENU
// ========================================


function Menu() {
  const [current, setCurrent] = useState(0);
  const [incoming, setIncoming] = useState(null);
  const [direction, setDirection] = useState(1);

  const timer = useRef(null);
  const pendingMobileVideoScroll = useRef(false);

  // Preload the first frame of every menu category
  // before the user switches categories.
  useEffect(() => {
    const section = document.getElementById('menu');
    if (!section) return;

    let started = false;

    const preloadMenuFrames = () => {
      if (started) return;
      started = true;

      menuCategories.forEach((category) => {
        const firstFrame =
          frameManifest[category.folder]?.[0];

        if (!firstFrame) return;

        warmFirstFrame(
          category.folder,
          frameUrl(category.folder, firstFrame)
        );
      });
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          preloadMenuFrames();
          observer.disconnect();
        }
      },
      {
        rootMargin: '650px 0px',
        threshold: 0.01
      }
    );

    observer.observe(section);

    return () => observer.disconnect();
  }, []);

  const changeCategory = (next, movement, scrollToVideo = false) => {
    if (
      incoming !== null ||
      next < 0 ||
      next >= menuCategories.length
    ) {
      return;
    }

    pendingMobileVideoScroll.current =
      scrollToVideo &&
      window.matchMedia('(max-width: 760px)').matches;

    // Warm the target category's first frame immediately.
    const nextCategory = menuCategories[next];
    const firstFrame =
      frameManifest[nextCategory.folder]?.[0];

    if (firstFrame) {
      warmFirstFrame(
        nextCategory.folder,
        frameUrl(nextCategory.folder, firstFrame)
      );
    }

    setDirection(movement);
    setIncoming(next);

    timer.current = window.setTimeout(() => {
      setCurrent(next);
      setIncoming(null);
    }, window.matchMedia('(max-width: 760px)').matches ? 280 : 720);
  };

  useEffect(() => {
    return () => window.clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (incoming === null || !pendingMobileVideoScroll.current) return;

    pendingMobileVideoScroll.current = false;

    const scrollFrame = window.requestAnimationFrame(() => {
      const target = document.getElementById(
        `menu-video-${menuCategories[incoming].id}`
      );

      if (!target) return;

      const navbarHeight =
        document.querySelector('.site-nav')?.getBoundingClientRect().height ?? 72;
      const comfortableGap = 12;
      const targetTop =
        window.scrollY +
        target.getBoundingClientRect().top -
        navbarHeight -
        comfortableGap;

      window.scrollTo({
        top: Math.max(0, targetTop),
        behavior: 'smooth',
      });
    });

    return () => window.cancelAnimationFrame(scrollFrame);
  }, [incoming]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }),
      { threshold: 0.12 }
    );

    document
      .querySelectorAll(
        '#menu .reveal:not(.is-visible)'
      )
      .forEach((element) => observer.observe(element));

    return () => observer.disconnect();
  }, [current, incoming]);

  return (
    <section
      className="menu-section section-dark"
      id="menu"
    >
      <div className="menu-intro reveal">
        <p className="eyebrow">
          THE MENU · MADE FOR YOUR MOMENT
        </p>

        <h2>
          Something to <em>stay for.</em>
        </h2>
      </div>

      <div className="menu-viewport">
        <AnimatePresence
          mode="sync"
          initial={false}
          custom={direction}
        >
          <MenuSpread
            key={
              menuCategories[incoming ?? current].id
            }
            category={
              menuCategories[incoming ?? current]
            }
            current={incoming ?? current}
            direction={direction}
            onPrevious={() =>
              changeCategory(
                (incoming ?? current) - 1,
                -1
              )
            }
            onNext={() =>
              changeCategory(
                (incoming ?? current) + 1,
                1,
                true
              )
            }
            onNextSection={() => scrollTo('reviews')}
          />
        </AnimatePresence>
      </div>
    </section>
  );
}

// ========================================
// REVIEWS
// ========================================

function Reviews() {
  return (
    <section
      className="reviews-section section-cream"
      id="reviews"
    >
      <div className="reviews-head reveal">
        <div>
          <p className="eyebrow">
            KIND WORDS, QUIETLY SHARED
          </p>

          <h2>
            WHAT OUR CUSTOMERS<br />
            <em>SAY.</em>
          </h2>
        </div>

        <p>
          Good coffee. Beautiful moments.<br />
          Happy people.
        </p>
      </div>

      <p className="sample-note">
        Sample testimonials — illustrative only,
        not verified customer reviews.
      </p>

      <div className="review-grid">
        {reviews.map((review, index) => (
          <article
            className="review-card reveal"
            style={{
              '--delay': `${index * 100}ms`
            }}
            key={review.name}
          >
            <div className="review-image">
              <img
                src={review.image}
                alt={review.alt}
                loading="lazy"
              />
            </div>

            <div className="review-card-copy">
              <div
                className="stars"
                aria-label="5 out of 5 stars"
              >
                ★★★★★
              </div>

              <p>{review.quote}</p>

              <span>
                {review.name} <i>· SAMPLE</i>
              </span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

// ========================================
// CONTACT
// ========================================

function Contact() {
  return (
    <section
      className="contact-section section-green"
      id="contact"
    >
      <div className="contact-shell">
        <div className="contact-heading reveal">
          <p className="eyebrow">
            WE’LL PUT THE KETTLE ON
          </p>

          <h2>
            COME<br />
            VISIT <em>US.</em>
          </h2>

          <p>
            Your next favourite cup is waiting.
          </p>

          <a
            className="button-outline"
            href="https://www.google.com/maps/search/?api=1&query=YOUR+ADDRESS+HERE"
            target="_blank"
            rel="noreferrer"
          >
            Get directions <span>↗</span>
          </a>
        </div>

        <div className="contact-details reveal">
          <div>
            <span className="detail-label">
              FIND US
            </span>
            <p>[Add your address]</p>
          </div>

          <div>
            <span className="detail-label">
              SAY HELLO
            </span>

            <p>
              <a href="tel:">
                [Add phone number]
              </a>
              <br />
              <a href="mailto:">
                [Add email address]
              </a>
            </p>
          </div>

          <div>
            <span className="detail-label">
              COME BY
            </span>
            <p>[Add opening hours]</p>
          </div>

          <div>
            <span className="detail-label">
              FOLLOW ALONG
            </span>

            <p>
              <a
                href="https://instagram.com/"
                target="_blank"
                rel="noreferrer"
              >
                [Add Instagram profile] ↗
              </a>
            </p>
          </div>
        </div>

        <div className="map-placeholder reveal">
          <iframe
            title="Map placeholder — replace with your business address"
            src="https://www.google.com/maps?q=YOUR%20ADDRESS%20HERE&output=embed"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />

          <span>
            MAP · UPDATE WITH YOUR ADDRESS
          </span>
        </div>
      </div>
    </section>
  );
}

// ========================================
// FOOTER
// ========================================

function Footer() {
  const links = [
    ['Home', 'home'],
    ['Our Story', 'story'],
    ['Menu', 'menu'],
    ['Reviews', 'reviews'],
    ['Contact', 'contact']
  ];

  return (
    <footer className="site-footer">
      <div className="footer-top">
        <div>
          <a
            className="footer-wordmark"
            href="#home"
          >
            ROAST <span>&amp;</span> RITUAL
          </a>

          <p>Every Cup, A Beautiful Ritual.</p>
        </div>

        <div className="footer-links">
          {links.map(([label, id]) => (
            <a key={id} href={`#${id}`}>
              {label}
            </a>
          ))}

          <a
            href="https://instagram.com/"
            target="_blank"
            rel="noreferrer"
          >
            Instagram ↗
          </a>
        </div>

        <button
          className="back-top"
          type="button"
          onClick={() => scrollTo('home')}
        >
          BACK TO TOP <span>↑</span>
        </button>
      </div>

      <div className="footer-bottom">
        <span>
          © {new Date().getFullYear()} ROAST &amp; RITUAL
        </span>

        <span>
          MADE FOR THE MOMENTS IN BETWEEN.
        </span>

        <span>LOCATION TO BE ADDED</span>
      </div>
    </footer>
  );
}

// ========================================
// MAIN APP
// ========================================

export default function App() {
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }),
      {
        threshold: 0.12,
        rootMargin: '0px 0px -24px 0px'
      }
    );

    document
      .querySelectorAll('.reveal')
      .forEach((element) => observer.observe(element));

    return () => observer.disconnect();
  }, []);

  return (
    <>
      <Navbar />

      <main>
        <Hero />
        <Story />
        <Menu />
        <Reviews />
        <Contact />
      </main>

      <Footer />
    </>
  );
}
