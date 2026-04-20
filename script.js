document.addEventListener('DOMContentLoaded', () => {

    // =============================================
    // 2. CUSTOM CURSOR
    // =============================================
    const cursor = document.getElementById('custom-cursor');
    const follower = document.getElementById('cursor-follower');
    const hudPinned = document.getElementById('hud-pinned');
    let mX = window.innerWidth / 2, mY = window.innerHeight / 2;
    let fX = mX, fY = mY;

    window.addEventListener('mousemove', (e) => {
        mX = e.clientX; mY = e.clientY;
        cursor.style.left = `${mX}px`; cursor.style.top = `${mY}px`;
    });

    function animateCursor() {
        fX += (mX - fX) * 0.15; fY += (mY - fY) * 0.15;
        follower.style.left = `${fX}px`; follower.style.top = `${fY}px`;
        requestAnimationFrame(animateCursor);
    }
    animateCursor();

    const enterButton = document.getElementById('btn-enter');
    const introOverlay = document.getElementById('audio-unlock');
    if (enterButton && introOverlay) {
        enterButton.addEventListener('click', () => {
            introOverlay.classList.add('hidden');
        });
    }

    ['button', 'input[type="range"]', '.sensory-trigger'].forEach(sel => {
        document.querySelectorAll(sel).forEach(el => {
            el.addEventListener('mouseenter', () => {
                follower.classList.add('hover-active');
            });
            el.addEventListener('mouseleave', () => follower.classList.remove('hover-active'));
        });
    });

    // =============================================
    // 3. DATA REPOSITORY
    // =============================================
    const researchData = {
        intro:     { name: 'INTRODUCTION',    zoom: 1,   pos: { x: 0,    y: 0    }, ai: 10,  manual: 0 },
        alex:      { name: 'ALEX CASE STUDY', zoom: 2.2, pos: { x: 0.15, y: 0.15 }, ai: 90,  manual: 10 },
        an:        { name: 'AN ET AL (2025)',  zoom: 1.8, pos: { x: -0.2, y: -0.2 }, ai: 50,  manual: 85 },
        pilot:     { name: 'PILOT DECAY',     zoom: 1.5, pos: { x: 0.1,  y: -0.3 }, ai: 85,  manual: 15 },
        synthesis: { name: 'SYNTHESIS',       zoom: 1,   pos: { x: 0,    y: 0    }, ai: 15,  manual: 95 }
    };

    function getHudMetrics(sceneId, ai, manual) {
        if (sceneId === 'an') {
            return { retention: 89, plasticity: 73 };
        }

        if (sceneId === 'pilot') {
            const automation = Math.max(0, Math.min(100, ai - 15));
            return {
                retention: Math.max(18, 100 - Math.round(automation * 0.82)),
                plasticity: Math.max(12, 92 - Math.round(automation * 0.72))
            };
        }

        return {
            retention: Math.max(0, manual - ai * 0.4),
            plasticity: Math.max(5, manual * 0.9 + (100 - ai) * 0.1)
        };
    }

    // =============================================
    // 4. MAIN CANVAS ENGINE
    // =============================================
    class SensoryEngine {
        constructor() {
            this.canvas = document.getElementById('hybrid-canvas');
            this.ctx = this.canvas.getContext('2d');
            this.nodes = [];
            this.activeStudy = 'intro';
            this.zoom = 1; this.targetZoom = 1;
            this.offset = { x: 0, y: 0 }; this.targetOffset = { x: 0, y: 0 };
            this.ai = 0; this.manual = 0;
            this.burst = 0;
            this.draggedNode = null;
            this.dragStartX = 0; this.dragStartY = 0;
            this.resize();
            window.addEventListener('resize', () => this.resize());
            this.init();
            this.canvas.addEventListener('mousedown', (e) => this.onDown(e));
            document.addEventListener('mouseup', () => this.onUp());
            this.animate();
        }
        resize() { this.canvas.width = window.innerWidth; this.canvas.height = window.innerHeight; this.init(); }
        createNode() {
            return {
                x: Math.random() * this.canvas.width,
                y: Math.random() * this.canvas.height,
                vx: (Math.random() - 0.5),
                vy: (Math.random() - 0.5),
                r: 2 + Math.random() * 3,
                failed: false,
                ripple: 0,
                isDragging: false,
                ox: undefined,
                oy: undefined
            };
        }
        init() {
            this.nodes = [];
            const count = Math.floor((window.innerWidth * window.innerHeight) / 25000);
            this.baseNodeCount = count;
            for (let i = 0; i < count; i++) {
                this.nodes.push(this.createNode());
            }
        }
        syncNodeDensity(sceneId) {
            let targetCount = this.baseNodeCount;
            if (sceneId === 'alex') {
                targetCount = Math.floor(this.baseNodeCount * 1.55);
            } else if (sceneId === 'pilot') {
                targetCount = Math.floor(this.baseNodeCount * 1.7);
            }

            while (this.nodes.length < targetCount) {
                const node = this.createNode();
                node.ripple = sceneId === 'alex' || sceneId === 'pilot' ? 1 : 0;
                this.nodes.push(node);
            }

            if (this.nodes.length > targetCount) {
                this.nodes.length = targetCount;
            }
        }
        setScene(sceneId) {
            this.activeStudy = sceneId;
            const d = researchData[sceneId];
            this.targetZoom = d.zoom; this.targetOffset = d.pos;
            if (sceneId !== 'alex' || !this.userOverrodeAlex) { this.ai = d.ai; this.manual = d.manual; }
            this.syncNodeDensity(sceneId);
            document.getElementById('hud-study-name').textContent = d.name;
            hudPinned.classList.toggle('intro-focus', sceneId === 'intro' || sceneId === 'synthesis');
            if (sceneId === 'alex') this.triggerBurst();
            if (sceneId === 'pilot') this.triggerPilotFailure();
        }
        triggerPilotFailure() {
            if (this.activeStudy !== 'pilot') return;
            const h = this.nodes.filter(n => !n.failed);
            if (h.length) h[Math.floor(Math.random() * h.length)].failed = true;
            setTimeout(() => this.triggerPilotFailure(), 2500 + Math.random() * 2500);
        }
        getCanvasPos(cx, cy) {
            const w2 = this.canvas.width/2, h2 = this.canvas.height/2;
            return { x: (cx-w2)/this.zoom + w2 - this.offset.x*this.canvas.width, y: (cy-h2)/this.zoom + h2 - this.offset.y*this.canvas.height };
        }
        onDown(e) {
            const pos = this.getCanvasPos(e.clientX, e.clientY);
            const target = this.nodes.find(n => Math.hypot(n.x-pos.x, n.y-pos.y) < 30);
            if (target) {
                this.draggedNode = target; target.isDragging = true;
                target.ox = target.x; target.oy = target.y;
                this.dragStartX = e.clientX; this.dragStartY = e.clientY;
                follower.classList.add('drag-active');
            }
        }
        onUp() {
            if (this.draggedNode) {
                this.draggedNode.isDragging = false;
                this.draggedNode = null;
                follower.classList.remove('drag-active');
            }
        }
        triggerBurst() { this.burst = 2.0; }
        animate() {
            this.ctx.globalCompositeOperation = 'source-over';
            this.ctx.fillStyle = 'rgba(1, 2, 5, 0.2)';
            this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
            this.ctx.globalCompositeOperation = 'screen';
            this.zoom += (this.targetZoom - this.zoom) * 0.05;
            this.offset.x += (this.targetOffset.x - this.offset.x) * 0.05;
            this.offset.y += (this.targetOffset.y - this.offset.y) * 0.05;
            this.burst *= 0.95;
            const hudMetrics = getHudMetrics(this.activeStudy, this.ai, this.manual);
            const retention = hudMetrics.retention.toFixed(1);
            const plasticity = hudMetrics.plasticity.toFixed(1);
            document.getElementById('hud-retention').textContent = `${Math.round(hudMetrics.retention)}%`;
            document.getElementById('hud-plasticity').textContent = `${Math.round(hudMetrics.plasticity)}%`;
            const colorRGB = retention < 40 ? '255,42,85' : '0,229,255';
            this.ctx.save();
            this.ctx.translate(this.canvas.width/2, this.canvas.height/2);
            this.ctx.scale(this.zoom, this.zoom);
            this.ctx.translate(-this.canvas.width/2+this.offset.x*this.canvas.width, -this.canvas.height/2+this.offset.y*this.canvas.height);
            this.nodes.forEach((n, i) => {
                if (n.isDragging) { const p = this.getCanvasPos(mX, mY); n.x = p.x; n.y = p.y; }
                else {
                    if (n.ox !== undefined) { n.vx += (n.ox-n.x)*0.05; n.vy += (n.oy-n.y)*0.05; if (Math.hypot(n.ox-n.x,n.oy-n.y)<2){n.ox=undefined;n.oy=undefined;} }
                    n.x += n.vx * (parseFloat(plasticity)/100 + this.burst);
                    n.y += n.vy * (parseFloat(plasticity)/100 + this.burst);
                    if (n.x < -50) n.x = this.canvas.width+50;
                    if (n.x > this.canvas.width+50) n.x = -50;
                    if (n.y < -50) n.y = this.canvas.height+50;
                    if (n.y > this.canvas.height+50) n.y = -50;
                }
                n.vx *= 0.96; n.vy *= 0.96;
                this.nodes.slice(i+1).forEach(t => {
                    const d = Math.hypot(n.x-t.x, n.y-t.y);
                    if (d < 180) {
                        const alpha = (1-d/180)*(retention/100)*0.6;
                        this.ctx.strokeStyle = (n.failed||t.failed) ? `rgba(255,42,85,${alpha*2})` : `rgba(${colorRGB},${alpha})`;
                        this.ctx.lineWidth = (n.isDragging||t.isDragging) ? 2 : 0.5+(this.manual/100)*1.5;
                        this.ctx.beginPath(); this.ctx.moveTo(n.x,n.y);
                        this.ctx.bezierCurveTo(n.x+(t.x-n.x)*0.3, n.y+(t.y-n.y)*0.8, n.x+(t.x-n.x)*0.7, n.y+(t.y-n.y)*0.2, t.x, t.y);
                        this.ctx.stroke();
                    }
                });
            });
            this.nodes.forEach(n => {
                this.ctx.fillStyle = n.failed ? 'rgba(255,42,85,0.9)' : `rgba(${colorRGB},${plasticity/100})`;
                this.ctx.beginPath();
                this.ctx.arc(n.x, n.y, n.r * (n.isDragging ? 2 : n.failed ? 1.5 : 1), 0, Math.PI*2);
                this.ctx.fill();
                if (n.ripple > 0) {
                    this.ctx.strokeStyle = `rgba(0,229,255,${n.ripple})`;
                    this.ctx.lineWidth = 2;
                    this.ctx.beginPath(); this.ctx.arc(n.x, n.y, n.r+(1-n.ripple)*40, 0, Math.PI*2); this.ctx.stroke();
                    n.ripple -= 0.04;
                }
            });
            this.ctx.restore();
            requestAnimationFrame(() => this.animate());
        }
    }

    const engine = new SensoryEngine();

    // =============================================
    // 5. COMPARISON BARS (Section 02)
    // =============================================
    function animateCompareBars() {
        const fills = document.querySelectorAll('.compare-fill');
        const pctLLM = document.getElementById('pct-llm');
        const pctTrad = document.getElementById('pct-trad');
        fills.forEach(fill => { fill.style.width = fill.dataset.pct + '%'; });
        // Count up numbers
        let start = null;
        function countUp(ts) {
            if (!start) start = ts;
            const elapsed = ts - start;
            const progress = Math.min(elapsed / 8000, 1);
            const ease = 1 - Math.pow(1 - progress, 3);
            if (pctLLM) pctLLM.textContent = Math.round(ease * 89) + '%';
            if (pctTrad) pctTrad.textContent = Math.round(ease * 73) + '%';
            if (progress < 1) requestAnimationFrame(countUp);
        }
        requestAnimationFrame(countUp);
    }

    // Trigger when section 02 becomes visible
    const anSection = document.getElementById('scene-an');
    if (anSection) {
        const barObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => { if (entry.isIntersecting) { animateCompareBars(); barObserver.disconnect(); } });
        }, { threshold: 0.4 });
        barObserver.observe(anSection);
    }

    // =============================================
    // 6. AWARENESS SLIDER (Section 03)
    // =============================================
    const pilotSlider = document.getElementById('slider-pilot');
    const awarenessBar = document.getElementById('awareness-bar');
    const skillBar = document.getElementById('skill-bar');
    const pilotAutomation = document.getElementById('pilot-automation');
    const pilotAwareness = document.getElementById('pilot-awareness');
    const pilotSkills = document.getElementById('pilot-skills');
    const pilotStatus = document.getElementById('pilot-status');
    const pilotInsight = document.getElementById('pilot-insight');

    function updatePilotMetrics() {
        const automation = parseInt(pilotSlider.value, 10);
        const awareness = Math.max(5, 100 - Math.round(automation * 0.9));
        const skills = Math.max(4, 100 - Math.round(automation * 0.85));

        awarenessBar.style.width = awareness + '%';
        skillBar.style.width = skills + '%';

        awarenessBar.style.backgroundPosition = (100 - awareness) + '% 0';
        skillBar.style.backgroundPosition = (100 - skills) + '% 0';

        pilotAutomation.textContent = automation + '%';
        pilotAwareness.textContent = awareness + '%';
        pilotSkills.textContent = skills + '%';

        if (automation < 33) {
            pilotStatus.textContent = '— High engagement';
            pilotStatus.style.color = 'var(--accent)';
            pilotInsight.textContent = 'Manual monitoring is still doing real cognitive work, so awareness and skill retention stay comparatively strong.';
            engine.manual = Math.min(100, 78 - automation * 0.3);
            engine.ai = Math.max(15, automation);
            engine.triggerBurst();
        } else if (automation < 66) {
            pilotStatus.textContent = '— Partial drift';
            pilotStatus.style.color = '#ffaa00';
            pilotInsight.textContent = 'Automation is carrying more of the task, reducing mental rehearsal and beginning a measurable decline in awareness and skills.';
            engine.manual = Math.max(30, 62 - automation * 0.35);
            engine.ai = automation + 20;
        } else {
            pilotStatus.textContent = '— Atrophy risk';
            pilotStatus.style.color = 'var(--danger)';
            pilotInsight.textContent = 'High automation suppresses cognitive engagement, awareness slips fastest, and the operator shows the sharpest decline in core cognitive skills.';
            engine.manual = Math.max(8, 42 - automation * 0.3);
            engine.ai = Math.min(100, automation + 15);
        }
    }

    pilotSlider.addEventListener('input', () => {
        updatePilotMetrics();
    });

    updatePilotMetrics();

    // =============================================
    // 7. SCENE OBSERVER
    // =============================================
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('reveal-active');
                const id = entry.target.getAttribute('data-study');
                engine.setScene(id);
                updateSidebar(id);
            }
        });
    }, { threshold: 0.4 });

    document.querySelectorAll('.scene-block').forEach(s => observer.observe(s));

    function updateSidebar(id) {
        document.querySelectorAll('.index-item').forEach(item => {
            item.classList.remove('active');
            if (item.getAttribute('onclick') && item.getAttribute('onclick').includes(id)) item.classList.add('active');
        });
    }

    window.scrollToScene = (id) => document.getElementById(`scene-${id}`).scrollIntoView({ behavior: 'smooth' });

    document.querySelectorAll('.sensory-trigger').forEach(trigger => {
        trigger.addEventListener('mouseenter', () => engine.triggerBurst());
    });

    // =============================================
    // 8. ALEX SLIDER
    // =============================================
    const alexSlider = document.getElementById('slider-alex');
    const alexRet = document.getElementById('alex-retention');
    alexSlider.addEventListener('input', () => {
        engine.userOverrodeAlex = true;
        const val = parseInt(alexSlider.value);
        const ret = Math.max(0, 100 - val * 1.1);
        alexRet.textContent = `${Math.floor(ret)}%`;
        alexRet.style.color = ret < 30 ? 'var(--danger)' : '#fff';
        engine.ai = val; engine.manual = 100 - val;
    });

});
