import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Check, Clapperboard, Clock3, Film, MapPin, Play, Popcorn, Send, Sparkles, Ticket, Users, Vote, X } from 'lucide-react';

const movies = [
  { id:'social-network', poster:'/posters/social-network-web.jpg', title:'The Social Network', year:2010, language:'English', genre:'Drama · Tech', color:'poster-blue', blurb:'The story of the ideas, ambition, and fallout behind a campus startup.', trailer:'https://www.youtube.com/watch?v=lB95KLmpLR4' },
  { id:'imitation-game', poster:'/posters/imitation-game-web.jpg', title:'The Imitation Game', year:2014, language:'English', genre:'Drama · History', color:'poster-cream', blurb:'Codebreaking, big ideas, and the people who changed computing.', trailer:'https://www.youtube.com/watch?v=S5CjKEFb-sM' },
  { id:'the-martian', poster:'/posters/the-martian.jpg', title:'The Martian', year:2015, language:'English', genre:'Sci-fi · Comedy', color:'poster-orange', blurb:'One stranded astronaut. A lot of science. An unexpectedly funny ride.', trailer:'https://www.youtube.com/watch?v=ej3ioOneTy8' },
  { id:'mitchells-machines', poster:'/posters/mitchells-machines.jpg', title:'The Mitchells vs. the Machines', year:2021, language:'English', genre:'Animation · Comedy', color:'poster-purple', blurb:'A wonderfully chaotic family road trip meets a robot apocalypse.', trailer:'https://www.youtube.com/watch?v=_ak5dFt8Ar0' },
  { id:'hidden-figures', poster:'/posters/hidden-figures.jpg', title:'Hidden Figures', year:2016, language:'English', genre:'Drama · Inspiration', color:'poster-red', blurb:'Brilliant mathematicians take on impossible odds and reach for the stars.', trailer:'https://www.youtube.com/watch?v=5wfrDhgUMGI' },
  { id:'yewendoch-guday', poster:'/posters/yewendoch-guday.jpg', title:'Yewendoch Guday', local:'የወንዶች ጉዳይ', year:2007, language:'Amharic', genre:'Romantic comedy', color:'poster-pink', blurb:'A beloved Ethiopian romantic comedy, full of character and banter.', trailer:'https://www.youtube.com/results?search_query=Yewendoch+Guday+trailer', trailerLabel:'FIND TRAILER' },
  { id:'balageru', poster:'/posters/balageru.jpg', title:'Balageru', local:'ባላገሩ', year:2012, language:'Amharic', genre:'Buddy comedy', color:'poster-green', blurb:'A buddy comedy with an unmistakably Ethiopian point of view.', trailer:'https://www.youtube.com/watch?v=DFjMFJ5HANI' },
  { id:'adisu-sew', poster:'/posters/adisu-sew.jpg', title:'Adisu Sew', local:'አዲሱ ሰው', year:2021, language:'Amharic', genre:'Feature film', color:'poster-teal', blurb:'A popular Ethiopian film from 2021, in Amharic.', trailer:'https://www.youtube.com/results?search_query=Adisu+Sew+trailer', trailerLabel:'FIND TRAILER' },
  { id:'kezkazaw-tornet', poster:'/posters/kezkazaw-tornet.jpg', title:'Kezkazaw Tornet', local:'ቀዝቃዛው ጦርነት', year:2016, language:'Amharic', genre:'Romance', color:'poster-wine', blurb:'An Ethiopian romance from 2016, in Amharic.', trailer:'https://www.youtube.com/watch?v=3ITlLdV1FQE' },
];

const remoteBackend = import.meta.env.PROD;
// Sign-up and voting close 3 days from Dec 28, 2026 (Gondar time, UTC+3).
const COUNTDOWN_END = new Date('2026-12-31T23:59:59+03:00').getTime();
const voterKey = (() => { let key = localStorage.getItem('movie-night-voter-key'); if (!key) { key = crypto.randomUUID(); localStorage.setItem('movie-night-voter-key', key); } return key; })();
const attendeeKey = (() => { let key = localStorage.getItem('movie-night-attendee-key'); if (!key) { key = crypto.randomUUID(); localStorage.setItem('movie-night-attendee-key', key); } return key; })();
const readLocal = () => { try { return JSON.parse(localStorage.getItem('movie-night-data') || '{"attendees":[],"votes":{}}'); } catch { return { attendees:[], votes:{} }; } };
const loadRemoteStats = async () => {
  const response = await fetch('/api/stats', { cache:'no-store', headers:{ Accept:'application/json' } });
  if (!response.ok) throw new Error('Could not load the shared movie night totals.');
  return response.json();
};
const applyRemoteStats = stats => ({ attendees:Array(Number(stats.attendeeCount || 0)).fill(null), votes:stats.votes || {}, votingOpen:stats.votingOpen !== false, voteEpoch:Number(stats.voteEpoch || 0) });

function Countdown({ end }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const totalSeconds = Math.max(0, Math.floor((end - now) / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = n => String(n).padStart(2, '0');
  const cells = [[pad(days), 'DAYS'], [pad(hours), 'HRS'], [pad(minutes), 'MIN'], [pad(seconds), 'SEC']];
  const closed = totalSeconds === 0;
  return <div className="countdown" role="timer" aria-label={closed ? 'Closing time reached' : `Sign-up and voting close in ${days} days, ${hours} hours and ${minutes} minutes`}>
    {cells.map(([value, label]) => <span className="countdown-cell" key={label}><strong>{value}</strong><small>{label}</small></span>)}
  </div>;
}

function App() {
  const [data, setData] = useState(() => remoteBackend ? { attendees:[], votes:{}, votingOpen:true, voteEpoch:0 } : readLocal());
  const [form, setForm] = useState({ name:'', department:'Computer Science', telegram:'' });
  const [notice, setNotice] = useState('');
  const [showContact, setShowContact] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [backendReady, setBackendReady] = useState(!remoteBackend);
  const voteStorageKey = remoteBackend ? 'movie-night-d1-voted' : 'movie-night-voted';
  const [votedMovieId, setVotedMovieId] = useState(() => { const saved = localStorage.getItem(voteStorageKey); return movies.some(m => m.id === saved) ? saved : ''; });
  const [hasRegistered, setHasRegistered] = useState(() => Boolean(localStorage.getItem(remoteBackend ? 'movie-night-d1-registered' : 'movie-night-registered')) || (!remoteBackend && readLocal().attendees.length > 0));
  const [tab, setTab] = useState('All');
  const [showAll, setShowAll] = useState(false);
  const [filmsVisible, setFilmsVisible] = useState(false);
  const [activeHero, setActiveHero] = useState(0);
  const [heroDir, setHeroDir] = useState(1);
  const [leavingHero, setLeavingHero] = useState(null);
  const [heroPaused, setHeroPaused] = useState(false);
  const heroArtRef = useRef(null);
  const heroWheelLock = useRef(false);
  const heroWheelTimer = useRef(null);
  const heroLeaveTimer = useRef(null);
  const heroSwipeStart = useRef(null);
  const heroSwipeHandled = useRef(false);

  const getCardDelta = (index, active, total) => {
    let delta = (index - active + total) % total;
    if (delta > total / 2) delta -= total;
    return delta;
  };

  const selectHeroCard = index => {
    const next = ((index % movies.length) + movies.length) % movies.length;
    const direction = Math.sign(getCardDelta(next, activeHero, movies.length)) || 1;
    setHeroDir(direction);
    setActiveHero(prev => {
      if (prev === next) return prev;
      setLeavingHero(prev);
      window.clearTimeout(heroLeaveTimer.current);
      heroLeaveTimer.current = window.setTimeout(() => setLeavingHero(null), 540);
      return next;
    });
  };

  const stepHeroCard = dir => {
    setHeroDir(dir);
    setActiveHero(prev => {
      const next = (prev + dir + movies.length) % movies.length;
      setLeavingHero(prev);
      window.clearTimeout(heroLeaveTimer.current);
      heroLeaveTimer.current = window.setTimeout(() => setLeavingHero(null), 540);
      return next;
    });
  };

  useEffect(() => {
    const el = heroArtRef.current;
    if (!el) return;
    const onWheel = e => {
      if (Math.abs(e.deltaY) < 8) return;
      e.preventDefault();
      if (heroWheelLock.current) return;
      heroWheelLock.current = true;
      stepHeroCard(e.deltaY > 0 ? 1 : -1);
      window.clearTimeout(heroWheelTimer.current);
      heroWheelTimer.current = window.setTimeout(() => { heroWheelLock.current = false; }, 260);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    if (heroPaused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => stepHeroCard(1), 4800);
    return () => window.clearInterval(timer);
  }, [heroPaused]);

  useEffect(() => {
    if (!remoteBackend) return;
    let active = true;
    const load = async () => {
      try {
        const stats = await loadRemoteStats();
        if (!active) return;
        setData(applyRemoteStats(stats));
        const previousEpoch = Number(localStorage.getItem('movie-night-d1-vote-epoch') || 0);
        if (previousEpoch !== Number(stats.voteEpoch || 0)) { localStorage.removeItem('movie-night-d1-voted'); setVotedMovieId(''); localStorage.setItem('movie-night-d1-vote-epoch', String(stats.voteEpoch || 0)); }
        setBackendReady(true);
      } catch {
        if (!active) return;
        setBackendReady(false);
        setNotice('Shared sign-ups and votes are temporarily unavailable. Please try again shortly.');
      }
    };
    load();
    const interval = window.setInterval(load, 5000);
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    window.addEventListener('focus', load);
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; window.clearInterval(interval); window.removeEventListener('focus', load); document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  useEffect(() => {
    if (remoteBackend) return;
    const onStorage = e => { if (e.key === 'movie-night-data') setData(readLocal()); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    const section = document.getElementById('films');
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => setFilmsVisible(entry.isIntersecting), { threshold:0.05 });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const totalVotes = Object.values(data.votes).reduce((a,b) => a + Number(b || 0), 0);
  const leader = movies.reduce((a,m) => (data.votes[m.id] || 0) > (data.votes[a.id] || 0) ? m : a, movies[0]);
  const visibleMovies = useMemo(() => movies.filter(m => tab === 'All' || m.language === tab), [tab]);
  const pick = async movie => {
    if (data.votingOpen === false) { setNotice('Voting is currently closed.'); return; }
    if (votedMovieId === movie.id) { setNotice(`You already voted for ${movie.title}. You can change it to another film any time.`); return; }
    const changing = Boolean(votedMovieId);
    if (remoteBackend) {
      if (!backendReady) { setNotice('The shared vote counter is reconnecting. Please try again shortly.'); return; }
      try {
        const response = await fetch('/api/vote', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ voterKey, movieId:movie.id }) });
        if (!response.ok) throw new Error('Vote was not saved.');
        localStorage.setItem('movie-night-d1-voted', movie.id);
        setVotedMovieId(movie.id);
        setData(applyRemoteStats(await loadRemoteStats()));
        setNotice(changing ? `Your vote moved to ${movie.title}!` : `Your pick for ${movie.title} is counted!`);
      } catch {
        setNotice('Could not save your vote. Please try again.');
        return;
      }
      window.setTimeout(() => setNotice(''), 3500);
      return;
    }
    const votes = { ...data.votes };
    if (changing) votes[votedMovieId] = Math.max(0, Number(votes[votedMovieId] || 0) - 1);
    votes[movie.id] = Number(votes[movie.id] || 0) + 1;
    const next = { ...data, votes };
    setData(next); localStorage.setItem('movie-night-data', JSON.stringify(next));
    localStorage.setItem('movie-night-voted', movie.id); setVotedMovieId(movie.id);
    setNotice(changing ? `Your vote moved to ${movie.title}!` : `Your pick for ${movie.title} is counted!`);
    window.setTimeout(() => setNotice(''), 3500);
  };
  const join = async e => {
    e.preventDefault();
    if (hasRegistered) { setNotice('You have already registered from this browser.'); return; }
    setNotice(''); setSubmitting(true);
    const attendee = { id:crypto.randomUUID(), name:form.name.trim(), department:form.department.trim(), telegram_username:form.telegram.trim().replace(/^@/, ''), created_at:new Date().toISOString() };
    if (remoteBackend) {
      if (!backendReady) { setNotice('The shared sign-up list is reconnecting. Please try again shortly.'); setSubmitting(false); return; }
      try {
        const response = await fetch('/api/register', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ clientKey:attendeeKey, name:attendee.name, department:attendee.department, telegramUsername:attendee.telegram_username }) });
        if (response.status === 409) {
          localStorage.setItem('movie-night-d1-registered', 'true');
          setHasRegistered(true);
          setNotice('This browser is already on the RSVP list.');
          setSubmitting(false);
          return;
        }
        if (!response.ok) throw new Error('Sign-up was not saved.');
        localStorage.setItem('movie-night-d1-registered', 'true');
        setHasRegistered(true);
        setForm({name:'',department:'Computer Science',telegram:''});
        setData(applyRemoteStats(await loadRemoteStats()));
        setNotice('You’re on the list. See you at movie night!');
      } catch {
        setNotice('Could not save your sign-up. Please try again.');
      }
      setSubmitting(false);
      window.setTimeout(() => setNotice(''), 4500);
      return;
    }
    const next = { ...data, attendees:[attendee, ...data.attendees] }; setData(next); localStorage.setItem('movie-night-data', JSON.stringify(next)); localStorage.setItem('movie-night-registered', 'true'); setHasRegistered(true); setForm({name:'',department:'Computer Science',telegram:''}); setNotice('You’re on the list. See you at movie night!'); setSubmitting(false);
    window.setTimeout(() => setNotice(''), 4500);
  };
  const initials = name => name.split(/\s+/).map(part => part[0]).join('').slice(0,2).toUpperCase();

  return <>
    <header className="nav"><a className="brand" href="#top" aria-label="Campus Movie Night home"><span className="brand-icon"><Clapperboard size={20}/></span><span>Movie-night<span className="brand-dot">.</span></span></a><nav className="nav-links"><a href="#films">THE LINEUP</a><a href="#people">WHO'S IN</a><a href="#details">THE PLAN</a></nav><a className="nav-cta" href="#join">COUNT ME IN <ArrowRight size={15}/></a></header>
    <main id="top">
      <section className="hero">
        <div className="hero-noise"/><div className="hero-copy"><div className="eyebrow"><span className="live-dot"/> UoG INFORMATICS · MOVIE NIGHT</div><h1>Your campus.<br/>Your <span className="highlight">movie.</span></h1><p className="hero-sub">One big screen. Good people. Snacks on us.<br/>Pick the film, bring your people, make a night of it.</p><div className="hero-actions"><a href="#join" className="button button-lime">I'M IN <ArrowRight size={17}/></a><a href="#films" className="text-link">Explore the lineup <ArrowDown size={15}/></a></div><div className="hero-meta"><div className="hero-count" role="status" aria-live="polite" aria-atomic="true"><span key={data.attendees.length} className="hero-count-num">{data.attendees.length}</span><span className="hero-count-text">STUDENTS<br/>ARE INTERESTED</span><span className="hero-count-live"><i/>LIVE</span></div><div className="hero-timer"><span className="hero-timer-label">VOTING CLOSES IN</span><Countdown end={COUNTDOWN_END}/></div></div></div>
        <div ref={heroArtRef} className="hero-art" aria-label="Featured movie posters" tabIndex={0} onPointerEnter={() => setHeroPaused(true)} onPointerLeave={() => setHeroPaused(false)} onFocus={() => setHeroPaused(true)} onBlur={() => setHeroPaused(false)} onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); stepHeroCard(1); } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); stepHeroCard(-1); } }}>
          <div className="hero-image-stack" onPointerDown={e => { heroSwipeStart.current = { x:e.clientX, y:e.clientY }; heroSwipeHandled.current = false; }} onPointerUp={e => { if (heroSwipeStart.current === null) return; const dx = e.clientX - heroSwipeStart.current.x; const dy = e.clientY - heroSwipeStart.current.y; heroSwipeStart.current = null; if (Math.max(Math.abs(dx),Math.abs(dy)) >= 32) { heroSwipeHandled.current = true; stepHeroCard(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : -1) : (dy < 0 ? 1 : -1)); } }} onPointerCancel={() => { heroSwipeStart.current = null; }}>
            {movies.map((movie, index) => {
              const delta = getCardDelta(index, activeHero, movies.length);
              const isVisible = Math.abs(delta) <= 1;
              const isLeaving = leavingHero === index;
              return <button key={movie.id} type="button" className={`hero-image-card${isLeaving ? ' is-leaving' : ''}`} data-delta={delta} data-dir={heroDir > 0 ? 'next' : 'prev'} tabIndex={isVisible ? 0 : -1} aria-hidden={!isVisible} aria-label={`Show ${movie.title}`} aria-current={delta === 0 ? 'true' : undefined} onClick={() => { if (heroSwipeHandled.current) { heroSwipeHandled.current = false; return; } if (delta !== 0) selectHeroCard(index); }}>
                <img src={movie.poster} alt={movie.title} draggable="false"/>
                <span className="hero-image-scrim"/>
                <span className="hero-image-shade"/>
                <span className="hero-image-caption"><small>{movie.language} · {movie.year}</small><strong>{movie.title}</strong>{movie.local && <em>{movie.local}</em>}</span>
              </button>;
            })}
          </div>
          <div className="hero-carousel-dots" role="group" aria-label="Choose a featured movie poster">
            {movies.map((movie, index) => <button key={movie.id} type="button" aria-label={`Show ${movie.title}`} aria-pressed={activeHero === index} className={activeHero === index ? 'active' : ''} onClick={() => selectHeroCard(index)}/>)}
          </div>
        </div>
      </section>
      <div className="ticker" aria-hidden="true"><div className="ticker-track">{Array.from({length:4},(_,i)=><span key={i}>YOUR NIGHT, YOUR PICK <span className="ticker-star"><Sparkles size={13} strokeWidth={1.7}/></span> MOVIES · SNACKS · FRIENDS <span className="ticker-star"><Sparkles size={13} strokeWidth={1.7}/></span> GONDAR <span className="ticker-star"><Sparkles size={13} strokeWidth={1.7}/></span> YOUR NIGHT, YOUR PICK <span className="ticker-star"><Sparkles size={13} strokeWidth={1.7}/></span></span>)}</div></div>
      <section className="intro section-wrap"><div className="section-kicker">01 / THE IDEA</div><div className="intro-main"><div><h2>Less scrolling.<br/>More <span className="serif-word">screen time.</span></h2></div><div className="intro-aside"><p>This night belongs to the students who show up. Tell us you're coming, choose a film, and the crowd favorite gets the big screen. <b>Easy.</b></p><div className="feature-pills"><span><Users size={14}/> For 4th year students</span><span><Popcorn size={14}/> Snacks included</span></div></div></div><div className="steps"><div className="step"><span className="step-n">01</span><span className="step-icon lime-icon"><Users size={21}/></span><div><h3>Save your spot</h3><p>Tell us you want to come.</p></div></div><div className="step-arrow"><ArrowRight size={20}/></div><div className="step"><span className="step-n">02</span><span className="step-icon orange-icon"><Vote size={21}/></span><div><h3>Pick your film</h3><p>Every student's pick counts.</p></div></div><div className="step-arrow"><ArrowRight size={20}/></div><div className="step"><span className="step-n">03</span><span className="step-icon purple-icon"><Sparkles size={21}/></span><div><h3>Show up & enjoy</h3><p>Big screen. Great snacks.</p></div></div></div></section>
      <section id="films" className="films-section"><div className="section-wrap"><div className="films-head"><div><div className="section-kicker">02 / THE SHORTLIST</div><h2>What's on<br/><span className="serif-word">your watchlist?</span></h2></div><div className="films-intro"><p>These are the contenders. Tap a card to vote for your favorite—the top pick wins movie night. You can change your vote any time before voting closes.</p><div className="movie-count"><Film size={16}/> {String(movies.length).padStart(2,'0')} FILMS IN THE RUNNING</div></div></div>
      <div className="films-toolbar"><div className={`tabs language-switcher ${filmsVisible?'language-switcher-visible':''}`} role="tablist" aria-label="Choose movie language">{['All','English','Amharic'].map(x=><button key={x} role="tab" aria-selected={tab===x} className={tab===x?'active':''} onClick={()=>setTab(x)}>{x === 'All'?'All films':x}</button>)}</div></div>
      <p className="vote-hint"><span className="vote-hint-dot"/> Voting is one tap. You can change your vote any time before voting closes.</p>
      <div className="movie-grid">{visibleMovies.map((m,i)=><article className="movie-card" key={m.id} style={{'--delay':`${i*55}ms`}}><div className={`poster ${m.color} poster-${m.id}`}><img className="poster-image" src={m.poster || `/posters/${m.id}.jpg`} alt={`${m.title} movie poster`} onError={e=>{e.currentTarget.style.display="none"}}/><div className="poster-topline poster-year"><span>{String(m.year).slice(-2)}</span></div><div className="poster-title">{m.title}</div><span className="poster-local">{m.local || m.genre}</span><span className="poster-index">FRAME / {String(i+1).padStart(2,'0')}</span></div><div className="movie-info"><div className="movie-title-row"><div><h3>{m.title}</h3>{m.local&&<span className="amharic-title">{m.local}</span>}</div><span className="vote-number"><strong>{Number(data.votes[m.id]||0)}</strong><small>VOTES</small></span></div><div className="movie-tags"><span>{m.language}</span><span>{m.genre}</span><span>{m.year}</span></div><p className="movie-blurb">{m.blurb}</p><div className={`movie-actions ${m.trailer?'has-trailer':''}`}><button className={`vote-button${votedMovieId===m.id?' is-voted':''}`} disabled={data.votingOpen===false} aria-label={data.votingOpen===false?'Voting is closed':votedMovieId===m.id?`You voted for ${m.title}`:votedMovieId?`Change your vote to ${m.title}`:`Vote for ${m.title}`} onClick={()=>pick(m)}>{data.votingOpen===false?'VOTING CLOSED':votedMovieId===m.id?'YOUR VOTE ✓':votedMovieId?'CHANGE VOTE':'VOTE FOR THIS FILM'} {votedMovieId===m.id?<Check size={15}/>:<ArrowRight size={15}/>}</button>{m.trailer&&<a className="trailer-button" href={m.trailer} target="_blank" rel="noopener noreferrer"><Play size={14} fill="currentColor"/> {m.trailerLabel || 'WATCH TRAILER'}</a>}</div></div></article>)}</div>
      <div className="leader-strip"><div className="leader-icon"><Sparkles size={18}/></div><div><span className="leader-label">CURRENT CROWD FAVORITE</span><strong>{totalVotes ? leader.title : 'The first vote is yours'}</strong></div><div className="leader-count">{totalVotes} <span>VOTES</span></div><a href="#join" className="leader-link">MAKE IT COUNT <ArrowRight size={14}/></a></div>
      </div></section>
      <section id="people" className="people-section"><div className="section-wrap people-layout"><div className="people-left"><div className="section-kicker">03 / THE GUEST LIST</div><h2>A good night<br/>starts with <span className="serif-word">you.</span></h2><p>Save your spot and make this the campus plan everyone's talking about.</p><a href="#join" className="button button-dark">SAVE MY SPOT <ArrowRight size={16}/></a><div className="attendee-count"><strong>{String(data.attendees.length).padStart(2,'0')}</strong><span>STUDENTS<br/>ON THE LIST</span></div></div><div className="guest-card"><div className="guest-card-head"><span>THE RSVP LIST</span><span className="guest-live"><i/> LIVE COUNT</span></div><div className="guest-list">{data.attendees.length===0?<div className="empty-guests"><span className="empty-icon"><Users size={16} strokeWidth={1.7}/></span><strong>Your name could be first.</strong><span>Good plans start with one person.</span></div>:data.attendees.slice(0,showAll?12:6).map((a,i)=><div className="guest-row" key={a?.id||i}><span className={`guest-avatar guest-${i%5}`}>{a ? initials(a.name||'Movie fan') : <Users size={15}/>}</span><span className="guest-name">{a?.name || 'UoG student'}</span><span className="guest-dept">{a?.department || 'INFORMATICS'}</span><Check size={16} className="guest-check"/></div>)}</div><div className="guest-payment-note"><Ticket size={16}/><p><strong>Payment will be announced soon.</strong> We’ll share the amount and how to pay here, after we know how many students are interested.</p></div>{data.attendees.length>6&&<button className="show-all" onClick={()=>setShowAll(!showAll)}>{showAll?'SHOW LESS':'SEE ALL '+data.attendees.length+' GUESTS'} <ArrowDown size={14}/></button>}<div className="guest-card-foot"><span>NO PRESSURE. JUST POPCORN.</span><span>UNIVERSITY OF GONDAR · 2026</span></div></div></div></section>
      <section id="details" className="details-section section-wrap"><div className="details-title"><div className="section-kicker">04 / THE PLAN</div><h2>Put it on<br/><span className="serif-word">the calendar.</span></h2></div><div className="details-card"><div className="details-top"><span className="details-mark">F<span>.</span></span><span className="details-label">MOVIE NIGHT FIELD NOTES</span><span className="details-number">NO. 001</span></div><div className="details-main"><div className="detail"><span className="detail-icon"><Clock3 size={19}/></span><div><small>WHEN</small><Countdown end={COUNTDOWN_END}/><span>Sign-up and voting close in 3 days</span></div></div><div className="detail"><span className="detail-icon"><MapPin size={19}/></span><div><small>WHERE</small><strong>University of Gondar</strong><span>We’re choosing the best place, inside or outside campus. We’ll announce it soon.</span></div></div><div className="detail"><span className="detail-icon"><Popcorn size={19}/></span><div><small>THE EXTRAS</small><strong>Snacks are on us</strong><span>Just bring your movie-night crew</span></div></div><div className="detail"><span className="detail-icon"><Ticket size={19}/></span><div><small>ENTRY</small><strong>Registered students only</strong><span>We check the sign-up list at the door. Not on the list, no entry.</span></div></div></div><div className="details-bottom"><span>ONE CAMPUS. ONE SCREEN. ALL OF US.</span><a href="#join">SAVE YOUR PLACE <ArrowRight size={14}/></a></div></div></section>
      <section id="join" className="join-section"><div className="join-shape shape-a"/><div className="join-shape shape-b"/><div className="join-inner"><div className="section-kicker">05 / YOUR INVITE</div><h2>Make it a<br/><span>movie night.</span></h2><p>Movie night is for 4th year students. Let us know you're interested. We'll keep count, share the plan, and pick the movie together.</p><p className="entry-note"><strong>Only registered students can enter on movie night.</strong> If your name is not on the sign-up list, you cannot come in. Sign up now to save your spot.</p><p className="payment-soon"><strong>Payment will be announced soon.</strong> We’ll share the amount and how to pay here.</p>{hasRegistered && !votedMovieId && data.votingOpen !== false && <div className="vote-prompt" role="status"><div><strong>You're on the list. Now pick a film.</strong><span>Voting is one tap. You can change your vote later.</span></div><a href="#films" className="vote-prompt-link">PICK A FILM <ArrowRight size={15}/></a></div>}
      <form className="join-form" onSubmit={join}><label htmlFor="guest-name">YOUR NAME</label><input id="guest-name" required minLength={2} maxLength={60} placeholder="Natnael Zemene" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/><label htmlFor="guest-department">DEPARTMENT <span>OPTIONAL</span></label><input id="guest-department" maxLength={80} placeholder="Computer Science" value={form.department} onChange={e=>setForm({...form,department:e.target.value})}/><label htmlFor="guest-telegram">TELEGRAM USERNAME <span>OPTIONAL</span></label><input id="guest-telegram" type="text" maxLength={33} pattern="(@?[A-Za-z0-9_]{5,32})?" title="Enter a Telegram username with 5–32 letters, numbers, or underscores." autoCapitalize="none" autoCorrect="off" spellCheck="false" placeholder="@yourusername" value={form.telegram} onChange={e=>setForm({...form,telegram:e.target.value})}/><button type="submit" className="button button-lime join-submit" disabled={submitting||hasRegistered}>{submitting?'SAVING YOUR SPOT…':hasRegistered?'ALREADY REGISTERED':'COUNT ME IN'} <ArrowRight size={17}/></button><span className="form-note"><Users size={14}/> You're joining {data.attendees.length} other interested students</span></form><p className="privacy-note">Your name and optional Telegram username help us plan and share event updates. Contact details stay private.</p></div><div className="join-side-art"><div className="join-circle"><Clapperboard size={64}/><span>SEE YOU<br/>AT THE<br/>MOVIES</span></div><span className="join-side-star"><Sparkles size={16} strokeWidth={1.5}/></span><span className="join-side-caption">BRING A FRIEND<br/>OR THREE.</span></div></section>
    </main><footer className="footer"><a className="brand footer-brand" href="#top"><span className="brand-icon"><Clapperboard size={18}/></span><span>Movie-night<span className="brand-dot">.</span></span></a><span className="footer-meta"><span className="footer-copy">UoG INFORMATICS · MOVIE NIGHT</span><a className="footer-made" href="https://t.me/vibraniumCoder" target="_blank" rel="noopener noreferrer">MADE BY NATHY-PAPA ↗</a></span><a href="#top" className="back-top">BACK TO TOP ↑</a></footer>
    <div className={`contact-widget${showContact ? ' is-open' : ''}`}>
      {showContact && <div className="contact-panel" role="dialog" aria-label="Contact us on Telegram"><div className="contact-panel-head"><strong>Questions or suggestions?</strong><span>Contact us on Telegram</span></div>{['nathyPapa21','LeVraiEdom','yemaryam777'].map(handle=><a key={handle} className="contact-link" href={`https://t.me/${handle}`} target="_blank" rel="noopener noreferrer"><Send size={14}/> @{handle}</a>)}</div>}
      <button type="button" className="contact-toggle" aria-expanded={showContact} aria-label={showContact ? 'Close contact list' : 'Contact us on Telegram'} onClick={()=>setShowContact(!showContact)}>{showContact ? <X size={17}/> : <><Send size={15}/> CONTACT US</>}</button>
    </div>
    {notice&&<div className="toast" role="status"><span className="toast-check"><Check size={16}/></span>{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss"><X size={16}/></button></div>}
  </>;
}
export default App;




