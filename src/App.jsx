import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { menuCategories, reviews, storyImages } from './menuData.js';
import { FrameSequencePlayer } from './frameSequence.js';
import frameManifest from 'virtual:roast-ritual-frame-manifest';

const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

const frameUrl = (folder, filename) => `/${encodeURIComponent(folder)}/${encodeURIComponent(filename)}`;

function FrameCanvas({ folder, fps = 12, fallback }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const context = canvas.getContext('2d', { alpha: false });
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frameFiles = frameManifest[folder] ?? [];
    const urls = frameFiles.map((filename) => frameUrl(folder, filename));
    if (!urls.length) return undefined;

    const lookAhead = Math.min(8, urls.length - 1);
    const imageCache = new Map();
    const retryTimers = new Set();
    let player = null;
    let currentIndex = 0;
    let visible = false;
    let starting = false;
    let disposed = false;

    const loadFrame = (frameIndex) => {
      const cached = imageCache.get(frameIndex);
      if (cached) return cached.promise;

      const entry = { image: null, ready: false, failed: false, attempts: 0, promise: null };
      entry.promise = new Promise((resolve) => {
        const request = () => {
          if (disposed) {
            resolve(false);
            return;
          }

          entry.attempts += 1;
          const image = new Image();
          entry.image = image;
          image.decoding = 'async';
          image.onload = async () => {
            try {
              if (typeof image.decode === 'function') await image.decode();
            } catch {
              // A successful load remains drawable if decode() rejects after onload.
            }
            entry.ready = Boolean(image.naturalWidth && image.naturalHeight);
            entry.failed = !entry.ready;
            resolve(entry.ready);
          };
          image.onerror = () => {
            if (entry.attempts < 3) {
              const retryTimer = window.setTimeout(() => {
                retryTimers.delete(retryTimer);
                request();
              }, entry.attempts * 180);
              retryTimers.add(retryTimer);
              return;
            }
            entry.failed = true;
            resolve(false);
          };
          image.src = urls[frameIndex];
        };
        request();
      });
      imageCache.set(frameIndex, entry);
      return entry.promise;
    };

    const draw = (image) => {
      if (!image?.naturalWidth || !canvas.isConnected) return;
      const width = canvas.width;
      const height = canvas.height;
      const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
      const drawWidth = image.naturalWidth * scale;
      const drawHeight = image.naturalHeight * scale;
      context.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
    };

    const requestWindow = (startIndex) => {
      for (let offset = 0; offset <= lookAhead; offset += 1) {
        void loadFrame((startIndex + offset) % urls.length);
      }
    };

    const pruneCache = (frameIndex) => {
      const keep = new Set();
      for (let offset = -1; offset <= lookAhead; offset += 1) {
        keep.add((frameIndex + offset + urls.length) % urls.length);
      }
      for (const [cachedIndex, entry] of imageCache) {
        if (keep.has(cachedIndex)) continue;
        if (!entry.ready && entry.image) {
          entry.image.onload = null;
          entry.image.onerror = null;
          entry.image.src = '';
        }
        imageCache.delete(cachedIndex);
      }
    };

    player = new FrameSequencePlayer({
      frameCount: urls.length,
      fps,
      requestFrame: (callback) => window.requestAnimationFrame(callback),
      cancelFrame: (id) => window.cancelAnimationFrame(id),
      onFrame: (frameIndex) => {
        currentIndex = frameIndex;
        const frame = imageCache.get(frameIndex);
        if (frame?.ready) {
          draw(frame.image);
          requestWindow((frameIndex + 1) % urls.length);
          pruneCache(frameIndex);
          return true;
        }
        if (frame?.failed) {
          console.error(`Unable to load frame ${frameFiles[frameIndex]} from "${folder}" after 3 attempts.`);
          return 'skip';
        }
        void loadFrame(frameIndex);
        return false;
      },
      onSkip: (frameIndex) => {
        currentIndex = frameIndex;
        requestWindow((frameIndex + 1) % urls.length);
      },
    });

    const start = async () => {
      if (disposed || !visible || starting || player.running) return;

      if (reducedMotion) {
        const ready = await loadFrame(0);
        if (ready && !disposed && visible) draw(imageCache.get(0).image);
        return;
      }

      starting = true;
      requestWindow(currentIndex);
      await Promise.all(Array.from({ length: Math.min(lookAhead + 1, urls.length) }, (_, offset) =>
        loadFrame((currentIndex + offset) % urls.length)));
      starting = false;
      if (disposed || !visible) return;

      if (imageCache.get(currentIndex)?.ready) player.start();
    };

    const stop = () => {
      visible = false;
      player.stop();
    };

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) void start();
      else stop();
    }, { rootMargin: '160px', threshold: 0.01 });
    observer.observe(canvas);

    return () => {
      disposed = true;
      observer.disconnect();
      player.dispose();
      retryTimers.forEach((timer) => window.clearTimeout(timer));
      retryTimers.clear();
      imageCache.forEach((entry) => {
        if (!entry.ready && entry.image) {
          entry.image.onload = null;
          entry.image.onerror = null;
          entry.image.src = '';
        }
      });
      imageCache.clear();
    };
  }, [folder, fps]);

  return (
    <div className="frame-stage">
      <img className="frame-poster" src={fallback} alt="" aria-hidden="true" />
      <canvas ref={canvasRef} className="frame-canvas" width="1280" height="720" aria-label={`${folder} cinematic frame sequence`} />
      <span className="frame-grain" aria-hidden="true" />
    </div>
  );
}

function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const links = [['Home', 'home'], ['Our Story', 'story'], ['Menu', 'menu'], ['Reviews', 'reviews'], ['Contact', 'contact']];
  return (
    <header className={`site-nav ${scrolled ? 'is-scrolled' : ''} ${open ? 'menu-open' : ''}`}>
      <a className="wordmark" href="#home" onClick={() => setOpen(false)} aria-label="Roast and Ritual home">ROAST <span>&</span> RITUAL</a>
      <button className="mobile-toggle" type="button" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} onClick={() => setOpen(!open)}><i /><i /></button>
      <nav className="nav-links" aria-label="Main navigation">
        {links.map(([label, id]) => <a href={`#${id}`} key={id} onClick={() => setOpen(false)}>{label}</a>)}
      </nav>
      <a className="nav-cta" href="#menu" onClick={() => setOpen(false)}>Explore the menu <span>↗</span></a>
    </header>
  );
}

function Hero() {
  return (
    <section className="hero" id="home" aria-label="Roast and Ritual coffee">
      <FrameCanvas folder="coffee beans" fps={20} fallback={frameUrl('coffee beans', frameManifest['coffee beans']?.[0] ?? 'frame_000001.jpg')} />
      <div className="hero-shade" />
      <div className="hero-content">
        <p className="eyebrow hero-eyebrow">A MOMENT, MADE YOURS</p>
        <h1 className="hero-title"><span>ROAST</span><em>&amp;</em><span>RITUAL</span></h1>
        <p className="hero-tagline">Every Cup, A Beautiful Ritual.</p>
        <a className="round-link" href="#story" aria-label="Discover our story"><span>Discover<br />our story</span><b>↓</b></a>
      </div>
      <div className="hero-meta"><span>CRAFTED SLOWLY · SAVOURED FULLY</span><span>01 — 04</span></div>
    </section>
  );
}

function Story() {
  const storyRef = useRef(null);
  const { scrollYProgress } = useScroll({ target: storyRef, offset: ['start end', 'end start'] });
  const photoOneY = useTransform(scrollYProgress, [0, 1], [16, -16]);
  const photoTwoY = useTransform(scrollYProgress, [0, 1], [-12, 12]);
  const photoThreeY = useTransform(scrollYProgress, [0, 1], [12, -12]);
  const prefersReducedMotion = useReducedMotion();
  const parallaxOffsets = prefersReducedMotion ? [0, 0, 0] : [photoOneY, photoTwoY, photoThreeY];

  return (
    <section className="story-section section-cream" id="story" ref={storyRef}>
      <div className="section-shell">
        <div className="story-heading reveal">
          <p className="eyebrow">A SMALL PAUSE IN A LOUD WORLD</p>
          <h2>MORE THAN<br />JUST <em>COFFEE.</em></h2>
          <p className="story-copy">At Roast &amp; Ritual, coffee is more than a drink. It is an experience shaped by carefully selected beans, thoughtful brewing and a passion for exceptional flavours. Every cup invites you to slow down, savour the moment and enjoy the ritual.</p>
          <a className="text-link" href="#menu">Find your ritual <span>↗</span></a>
        </div>
        <div className="story-gallery">
          {storyImages.map((image, index) => <motion.figure className={`story-photo story-photo-${index + 1} reveal`} style={{ y: parallaxOffsets[index] }} key={image.src}>
            <img src={image.src} alt={image.alt} loading="lazy" />
            <figcaption><span>0{index + 1}</span>{image.caption}</figcaption>
          </motion.figure>)}
          <span className="story-seal" aria-hidden="true">SLOW<br />IS A<br />BEAUTIFUL<br />THING</span>
        </div>
      </div>
    </section>
  );
}

function ProductCard({ product, index }) {
  return (
    <article className="product-card reveal" style={{ '--delay': `${index * 110}ms` }}>
      <div className="product-image"><img src={product.image} alt={product.name} loading="lazy" /></div>
      <div className="product-copy">
        <div className="product-title-row"><h3>{product.name}</h3><span className="product-price">{product.price}</span></div>
        <p>{product.description}</p>
      </div>
      <span className="product-index">0{index + 1}</span>
    </article>
  );
}

const menuSpreadVariants = {
  enter: (movement) => ({ x: movement > 0 ? '7%' : '-7%', opacity: 0.35 }),
  center: { x: '0%', opacity: 1 },
  exit: (movement) => ({ x: movement > 0 ? '-7%' : '7%', opacity: 0.35 }),
};

function MenuSpread({ category, direction, current, onPrevious, onNext, onNextSection }) {
  return (
    <motion.article className="menu-spread" custom={direction} variants={menuSpreadVariants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.72, ease: [0.22, 0.75, 0.22, 1] }}>
      <div className="menu-visual">
        <FrameCanvas folder={category.folder} fps={category.fps} fallback={frameUrl(category.folder, frameManifest[category.folder]?.[0] ?? '')} />
        <div className="visual-gradient" />
        <div className="visual-caption"><span>ROAST &amp; RITUAL</span><span>{category.eyebrow.split('·')[1]?.trim() || 'MADE WITH CARE'}</span></div>
        <span className="visual-mark" aria-hidden="true">R<span>&</span>R</span>
      </div>
      <div className="menu-listing">
        <div className="category-heading reveal">
          <p className="eyebrow">{category.eyebrow}</p>
          <h2>{category.title}</h2>
          <p className="category-subtitle">{category.subtitle}</p>
        </div>
        <div className="product-list">{category.products.map((product, index) => <ProductCard key={product.name} product={product} index={index} />)}</div>
        <div className="category-controls">
          <button type="button" className="circle-control" onClick={onPrevious} disabled={current === 0} aria-label="Previous category">←</button>
          <span className="category-count">0{current + 1} <i /> 04</span>
          {current === menuCategories.length - 1
            ? <button type="button" className="next-section" onClick={onNextSection}>NEXT SECTION <span>↓</span></button>
            : <button type="button" className="next-category" onClick={onNext}>NEXT CATEGORY <span>→</span></button>}
        </div>
      </div>
    </motion.article>
  );
}

function Menu() {
  const [current, setCurrent] = useState(0);
  const [incoming, setIncoming] = useState(null);
  const [direction, setDirection] = useState(1);
  const timer = useRef(null);
  const changeCategory = (next, movement) => {
    if (incoming !== null || next < 0 || next >= menuCategories.length) return;
    setDirection(movement);
    setIncoming(next);
    timer.current = window.setTimeout(() => {
      setCurrent(next);
      setIncoming(null);
    }, 720);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    }), { threshold: 0.12 });
    document.querySelectorAll('#menu .reveal:not(.is-visible)').forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [current, incoming]);
  return (
    <section className="menu-section section-dark" id="menu">
      <div className="menu-intro reveal"><p className="eyebrow">THE MENU · MADE FOR YOUR MOMENT</p><h2>Something to <em>stay for.</em></h2></div>
      <div className="menu-viewport">
        <AnimatePresence mode="sync" initial={false} custom={direction}>
          <MenuSpread key={menuCategories[incoming ?? current].id} category={menuCategories[incoming ?? current]} current={incoming ?? current} direction={direction} onPrevious={() => changeCategory((incoming ?? current) - 1, -1)} onNext={() => changeCategory((incoming ?? current) + 1, 1)} onNextSection={() => scrollTo('reviews')} />
        </AnimatePresence>
      </div>
    </section>
  );
}

function Reviews() {
  return (
    <section className="reviews-section section-cream" id="reviews">
      <div className="reviews-head reveal"><div><p className="eyebrow">KIND WORDS, QUIETLY SHARED</p><h2>WHAT OUR CUSTOMERS<br /><em>SAY.</em></h2></div><p>Good coffee. Beautiful moments.<br />Happy people.</p></div>
      <p className="sample-note">Sample testimonials — illustrative only, not verified customer reviews.</p>
      <div className="review-grid">{reviews.map((review, index) => <article className="review-card reveal" style={{ '--delay': `${index * 100}ms` }} key={review.name}>
        <div className="review-image"><img src={review.image} alt={review.alt} loading="lazy" /></div>
        <div className="review-card-copy"><div className="stars" aria-label="5 out of 5 stars">★★★★★</div><p>{review.quote}</p><span>{review.name} <i>· SAMPLE</i></span></div>
      </article>)}</div>
    </section>
  );
}

function Contact() {
  return (
    <section className="contact-section section-green" id="contact">
      <div className="contact-shell">
        <div className="contact-heading reveal"><p className="eyebrow">WE’LL PUT THE KETTLE ON</p><h2>COME<br />VISIT <em>US.</em></h2><p>Your next favourite cup is waiting.</p><a className="button-outline" href="https://www.google.com/maps/search/?api=1&query=YOUR+ADDRESS+HERE" target="_blank" rel="noreferrer">Get directions <span>↗</span></a></div>
        <div className="contact-details reveal">
          <div><span className="detail-label">FIND US</span><p>[Add your address]</p></div>
          <div><span className="detail-label">SAY HELLO</span><p><a href="tel:">[Add phone number]</a><br /><a href="mailto:">[Add email address]</a></p></div>
          <div><span className="detail-label">COME BY</span><p>[Add opening hours]</p></div>
          <div><span className="detail-label">FOLLOW ALONG</span><p><a href="https://instagram.com/" target="_blank" rel="noreferrer">[Add Instagram profile] ↗</a></p></div>
        </div>
        <div className="map-placeholder reveal"><iframe title="Map placeholder — replace with your business address" src="https://www.google.com/maps?q=YOUR%20ADDRESS%20HERE&output=embed" loading="lazy" referrerPolicy="no-referrer-when-downgrade" /><span>MAP · UPDATE WITH YOUR ADDRESS</span></div>
      </div>
    </section>
  );
}

function Footer() {
  const links = [['Home', 'home'], ['Our Story', 'story'], ['Menu', 'menu'], ['Reviews', 'reviews'], ['Contact', 'contact']];
  return (
    <footer className="site-footer">
      <div className="footer-top"><div><a className="footer-wordmark" href="#home">ROAST <span>&amp;</span> RITUAL</a><p>Every Cup, A Beautiful Ritual.</p></div><div className="footer-links">{links.map(([label, id]) => <a key={id} href={`#${id}`}>{label}</a>)}<a href="https://instagram.com/" target="_blank" rel="noreferrer">Instagram ↗</a></div><button className="back-top" type="button" onClick={() => scrollTo('home')}>BACK TO TOP <span>↑</span></button></div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} ROAST &amp; RITUAL</span><span>MADE FOR THE MOMENTS IN BETWEEN.</span><span>LOCATION TO BE ADDED</span></div>
    </footer>
  );
}

export default function App() {
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    }), { threshold: 0.12, rootMargin: '0px 0px -24px 0px' });
    document.querySelectorAll('.reveal').forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);
  return <><Navbar /><main><Hero /><Story /><Menu /><Reviews /><Contact /></main><Footer /></>;
}
