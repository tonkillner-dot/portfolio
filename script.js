document.addEventListener('DOMContentLoaded', () => {
    // Initialize AOS (Animate On Scroll)
    AOS.init({
        once: true, // whether animation should happen only once - while scrolling down
        offset: 100, // offset (in px) from the original trigger point
        duration: 800, // values from 0 to 3000, with step 50ms
        easing: 'ease-out-cubic', // default easing for AOS animations
    });

    // Navbar Scroll Effect
    const navbar = document.getElementById('navbar');
    
    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            navbar.classList.add('scrolled');
        } else {
            navbar.classList.remove('scrolled');
        }
    });

    // Mobile Menu Toggle
    const mobileMenu = document.getElementById('mobile-menu');
    const navLinks = document.querySelector('.nav-links');
    const navItems = document.querySelectorAll('.nav-links a');

    mobileMenu.addEventListener('click', () => {
        navLinks.classList.toggle('active');
        const icon = mobileMenu.querySelector('i');
        if (navLinks.classList.contains('active')) {
            icon.classList.remove('fa-bars');
            icon.classList.add('fa-times');
        } else {
            icon.classList.remove('fa-times');
            icon.classList.add('fa-bars');
        }
    });

    // Close mobile menu when a link is clicked
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            if (navLinks.classList.contains('active')) {
                navLinks.classList.remove('active');
                const icon = mobileMenu.querySelector('i');
                icon.classList.remove('fa-times');
                icon.classList.add('fa-bars');
            }
        });
    });

    // Active Link Highlighting on Scroll
    const sections = document.querySelectorAll('section, header');
    
    window.addEventListener('scroll', () => {
        let current = '';
        
        sections.forEach(section => {
            const sectionTop = section.offsetTop;
            const sectionHeight = section.clientHeight;
            if (scrollY >= (sectionTop - 200)) {
                current = section.getAttribute('id');
            }
        });

        navItems.forEach(item => {
            item.classList.remove('active');
            if (item.getAttribute('href').substring(1) === current) {
                item.classList.add('active');
            }
        });
    });

    // --- Media Registry & Pre-Access Check-in System ---
    const STORAGE_KEY = 'kru_napharat_media_logs_v1';
    const FIREBASE_CONFIG = {
        apiKey: 'AIzaSyC2biz19UtTBufhmZMWVzdg_YgqeeKw6NE',
        authDomain: 'kru-napharat-portfolio.firebaseapp.com',
        projectId: 'kru-napharat-portfolio',
        storageBucket: 'kru-napharat-portfolio.firebasestorage.app',
        messagingSenderId: '431828747664',
        appId: '1:431828747664:web:413409e21a9241b7be1f15'
    };

    let db = null;
    let cloudLogs = [];
    let isCloudConnected = false;

    const MEDIA_CATALOG = [
        {
            id: 'M-01',
            title: 'Practice Library',
            category: 'เว็บฝึกทักษะ (ภาษาอังกฤษ CEFR)',
            grade: 'ทุกระดับชั้น',
            createdDate: '20 พ.ค. 2569',
            baseUses: 42,
            note: 'ใช้ฝึกอ่านเสริมทักษะภาษาอังกฤษและค้นคว้าคำศัพท์',
            url: 'https://practice-library.vercel.app/'
        },
        {
            id: 'M-02',
            title: 'เกมฝึกท่องสูตรคูณ',
            category: 'เกมการศึกษา 8-Bit',
            grade: 'ป.2 – ป.6',
            createdDate: '20 พ.ค. 2569',
            baseUses: 86,
            note: 'ใช้ฝึกทบทวนสูตรคูณก่อนเริ่มบทเรียนและช่วงคลินิกคณิตศาสตร์',
            url: 'https://multiplication-tables-kappa.vercel.app/'
        },
        {
            id: 'M-03',
            title: 'เกมส่วนย่อย-ส่วนรวม',
            category: 'เกมการศึกษา 8-Bit',
            grade: 'ป.1',
            createdDate: '20 พ.ค. 2569',
            baseUses: 64,
            note: 'ใช้ปูพื้นฐานความสัมพันธ์ของจำนวนในชั่วโมงคณิตศาสตร์ ป.1',
            url: 'https://p1-math-game.vercel.app/'
        },
        {
            id: 'M-04',
            title: 'รวมเกมคณิตศาสตร์ ป.1',
            category: 'เกมการศึกษา 8-Bit',
            grade: 'ป.1',
            createdDate: '24 พ.ค. 2569',
            baseUses: 58,
            note: 'ใช้จัดกิจกรรม Active Learning หมวดจำนวน การบวก-ลบ และเรขาคณิต',
            url: 'https://all-p1-math-games.vercel.app/'
        },
        {
            id: 'M-05',
            title: 'MATH NITRO: ซิ่งประลองคณิต',
            category: 'เกมแข่งขัน 2 ผู้เล่น',
            grade: 'ป.2 & ป.6',
            createdDate: '9 ก.ย. 2569',
            baseUses: 47,
            note: 'ใช้ประลองทักษะคิดเลขเร็วและสมบัติรูปสี่เหลี่ยมบนจอสัมผัส',
            url: 'https://tonkillner-dot.github.io/p2-math-racing/'
        },
        {
            id: 'M-06',
            title: 'Math Slingshot: ศึกหนังสติ๊กคณิต',
            category: 'เกมแข่งขัน 2 ผู้เล่น',
            grade: 'ป.1, ป.2, ป.6',
            createdDate: '9 ก.ย. 2569',
            baseUses: 39,
            note: 'ใช้แข่งขันตอบโจทย์เก็บกระสุนและสรุปบทเรียนในชั้นเรียน',
            url: 'https://math-slingshot-duel.calm-bear-0402.chatgpt.site/'
        },
        {
            id: 'M-07',
            title: 'ชุดสื่อเตรียมสอบ O-NET คณิตศาสตร์ ป.6',
            category: 'สื่อเตรียมสอบ (PDF)',
            grade: 'ป.6',
            createdDate: '11 ธ.ค. 2569',
            baseUses: 34,
            note: 'ใช้ประกอบการสอนซ่อมเสริม Pre O-NET และวิเคราะห์โจทย์ตามแนวคิดโพลยา',
            url: 'https://drive.google.com/file/d/1NyULNQ7uJ2GpVmTlrw5Cn2MblIY9Yc-O/view?usp=sharing'
        },
        {
            id: 'M-08',
            title: 'แบบฝึกหัดทบทวน การบวก ลบ คูณ หารทศนิยม (100 ข้อ)',
            category: 'แบบฝึกหัดทบทวน (PDF / 21 หน้า)',
            grade: 'ป.4 – ป.6',
            createdDate: '11 ธ.ค. 2569',
            baseUses: 28,
            note: 'แบบฝึก 4 สเต็ปพร้อมตัวอย่างวิธีคิด (บวกลบ 32, คูณ 24, หาร 24, ระคน 20 ข้อ)',
            url: 'https://drive.google.com/file/d/1wzVnDj4zT4__5_ZEmZYKTTWCjKZ_cFk7/view?usp=sharing'
        },
        {
            id: 'M-09',
            title: 'ENGLISH NITRO: ซิ่งประลองคำศัพท์ ป.3',
            category: 'เกมแข่งขัน 2 ผู้เล่น (คำศัพท์อังกฤษ)',
            grade: 'ป.3',
            createdDate: '29 ธ.ค. 2569',
            baseUses: 15,
            note: 'จำบัตรคำ 10 คำ ขับรถหลบสิ่งกีดขวาง ชนกล่องของขวัญ เลือกเล่นเองหรือโยนให้อีกฝั่งตอบ',
            url: 'p3-eng-racing/index.html'
        },
        {
            id: 'M-10',
            title: 'Vocab Turbo Duel: แข่งรถคำศัพท์ 2 ฝั่ง',
            category: 'เกมแข่งขัน 2 ผู้เล่น (คำศัพท์อังกฤษ)',
            grade: 'ป.1 – ป.6',
            createdDate: '29 ธ.ค. 2569',
            baseUses: 15,
            note: 'เกมแข่งรถคำศัพท์จอสัมผัส 2 ฝั่ง (ป.1–ป.3 / ป.4–ป.6) ต่างคนต่างซิ่ง พร้อมกล่องของขวัญและกล่องวัดใจ',
            url: 'https://tonkillner-dot.github.io/vocab-turbo-duel/'
        }
    ];

    const SAMPLE_USAGE_LOGS = [
        { timestamp: '29 ธ.ค. 2569 13:20', mediaId: 'M-10', mediaTitle: 'Vocab Turbo Duel: แข่งรถคำศัพท์ 2 ฝั่ง', role: 'ครู', detail: 'นายนภรัฐ อุดเต็น (ทดลองเปิดใช้เกมแข่งรถคำศัพท์ 2 ฝั่ง ป.1–ป.6)' },
        { timestamp: '29 ธ.ค. 2569 12:45', mediaId: 'M-09', mediaTitle: 'ENGLISH NITRO: ซิ่งประลองคำศัพท์ ป.3', role: 'ครู', detail: 'นายนภรัฐ อุดเต็น (ทดลองเปิดใช้เกมคำศัพท์ ป.3 แบ่ง 2 จอ)' },
        { timestamp: '11 ธ.ค. 2569 14:00', mediaId: 'M-08', mediaTitle: 'แบบฝึกหัดทบทวน การบวก ลบ คูณ หารทศนิยม (100 ข้อ)', role: 'นักเรียน', detail: 'นักเรียนชั้น ป.4 – ป.6 (ฝึกทบทวนทศนิยม 4 สเต็ป)' },
        { timestamp: '11 ธ.ค. 2569 10:15', mediaId: 'M-07', mediaTitle: 'ชุดสื่อเตรียมสอบ O-NET คณิตศาสตร์ ป.6', role: 'ครู', detail: 'นายนภรัฐ อุดเต็น (ใช้ติวเข้มโจทย์ปัญหา ป.6)' },
        { timestamp: '11 ธ.ค. 2569 09:40', mediaId: 'M-07', mediaTitle: 'ชุดสื่อเตรียมสอบ O-NET คณิตศาสตร์ ป.6', role: 'นักเรียน', detail: 'นักเรียนชั้น ป.6 (11 คน - ฝึกทำแบบฝึกทักษะ O-NET)' },
        { timestamp: '4 ธ.ค. 2569 13:20', mediaId: 'M-02', mediaTitle: 'เกมฝึกท่องสูตรคูณ', role: 'นักเรียน', detail: 'ด.ช.อธิคุณ ปาทาไตร (ป.4)' },
        { timestamp: '27 พ.ย. 2569 11:05', mediaId: 'M-06', mediaTitle: 'Math Slingshot: ศึกหนังสติ๊กคณิต', role: 'นักเรียน', detail: 'นักเรียนชั้น ป.6 (กิจกรรมกลุ่มทบทวนเรขาคณิต)' },
        { timestamp: '18 พ.ย. 2569 14:30', mediaId: 'M-05', mediaTitle: 'MATH NITRO: ซิ่งประลองคณิต', role: 'ครู', detail: 'นางสาวณัฐวดี สุทธหลวง (ร.ร.บ้านส้อเด่นพัฒนา)' },
        { timestamp: '12 พ.ย. 2569 10:00', mediaId: 'M-03', mediaTitle: 'เกมส่วนย่อย-ส่วนรวม', role: 'นักเรียน', detail: 'ด.ญ.ณัฐภัสสร อินทำ (ป.1)' },
        { timestamp: '29 ต.ค. 2569 15:10', mediaId: 'M-01', mediaTitle: 'Practice Library', role: 'บุคคลทั่วไป', detail: 'ผู้ปกครองนักเรียน ป.6 (ฝึกอ่านภาษาอังกฤษที่บ้าน)' },
        { timestamp: '16 ต.ค. 2569 09:50', mediaId: 'M-04', mediaTitle: 'รวมเกมคณิตศาสตร์ ป.1', role: 'นักเรียน', detail: 'นักเรียนชั้น ป.1 (ฝึกบวกเลข 1–20)' },
        { timestamp: '28 ก.ย. 2569 11:25', mediaId: 'M-06', mediaTitle: 'Math Slingshot: ศึกหนังสติ๊กคณิต', role: 'แขก', detail: 'ผู้เยี่ยมชมเว็บไซต์ (เข้าใช้งานด่วน)' },
        { timestamp: '15 ก.ย. 2569 13:45', mediaId: 'M-05', mediaTitle: 'MATH NITRO: ซิ่งประลองคณิต', role: 'นักเรียน', detail: 'นักเรียนชั้น ป.2 และ ป.6 (แข่งคิดเลขเร็วหน้าจอสัมผัส)' },
        { timestamp: '10 ก.ย. 2569 10:30', mediaId: 'M-05', mediaTitle: 'MATH NITRO: ซิ่งประลองคณิต', role: 'ครู', detail: 'นายนภรัฐ อุดเต็น (ทดลองใช้สื่อเปิดชั้นเรียน)' },
        { timestamp: '20 ส.ค. 2569 14:15', mediaId: 'M-02', mediaTitle: 'เกมฝึกท่องสูตรคูณ', role: 'นักเรียน', detail: 'นักเรียนชั้น ป.5 (5 คน - กิจกรรมคลินิกคณิตศาสตร์)' },
        { timestamp: '24 ก.ค. 2569 11:10', mediaId: 'M-01', mediaTitle: 'Practice Library', role: 'ครู', detail: 'คณะครูกลุ่มสาระฯ (แลกเปลี่ยนเรียนรู้ PLC/SLC)' },
        { timestamp: '18 มิ.ย. 2569 09:20', mediaId: 'M-04', mediaTitle: 'รวมเกมคณิตศาสตร์ ป.1', role: 'บุคคลทั่วไป', detail: 'ครูเครือข่าย สพป.น่าน เขต 2 (ศึกษาดูงานสื่อนวัตกรรม)' },
        { timestamp: '28 พ.ค. 2569 13:05', mediaId: 'M-03', mediaTitle: 'เกมส่วนย่อย-ส่วนรวม', role: 'นักเรียน', detail: 'นักเรียนชั้น ป.1 (ฝึกความสัมพันธ์จำนวนแบบส่วนย่อย-ส่วนรวม)' },
        { timestamp: '21 พ.ค. 2569 10:40', mediaId: 'M-02', mediaTitle: 'เกมฝึกท่องสูตรคูณ', role: 'แขก', detail: 'ผู้เยี่ยมชมเว็บไซต์ (เข้าใช้งานด่วน)' }
    ];

    const THAI_MONTHS_SHORT = [
        'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
        'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
    ];

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = String(text || '');
        return div.innerHTML;
    }

    function formatThaiDateTime(date) {
        const day = date.getDate();
        const month = THAI_MONTHS_SHORT[date.getMonth()];
        const yearBE = date.getFullYear() + 543;
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        return `${day} ${month} ${yearBE} ${hours}:${minutes}`;
    }

    function loadUserLogs() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch (err) {
            return [];
        }
    }

    function saveUserLogs(logs) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));
        } catch (err) {
            // Ignore storage quota errors
        }
    }

    function getActiveNewLogs() {
        return isCloudConnected ? cloudLogs : loadUserLogs();
    }

    function getAllLogs() {
        return [...getActiveNewLogs(), ...SAMPLE_USAGE_LOGS];
    }

    function setDbStatus(isOnline) {
        const noteEl = document.getElementById('db-status-note');
        if (!noteEl) return;
        if (isOnline) {
            noteEl.innerHTML = '<i class="fas fa-cloud"></i> เชื่อมต่อฐานข้อมูล Firebase แล้ว — ยอดเข้าใช้และบันทึกอัปเดตเรียลไทม์ทุกเครื่อง (รวมสถิติตัวอย่าง พ.ค. – ธ.ค. 2569)';
        } else {
            noteEl.innerHTML = '<i class="fas fa-info-circle"></i> ยอดเข้าใช้บันทึกบนเครื่องนี้ชั่วคราว (ไม่สามารถเชื่อมต่อ Firebase ได้ในขณะนี้)';
        }
    }

    function initFirebaseRealtime() {
        try {
            if (typeof firebase === 'undefined' || !firebase.firestore) {
                setDbStatus(false);
                return;
            }
            if (!firebase.apps.length) {
                firebase.initializeApp(FIREBASE_CONFIG);
            }
            db = firebase.firestore();
            db.collection('media_usage_logs')
                .orderBy('createdAtMs', 'desc')
                .limit(500)
                .onSnapshot((snapshot) => {
                    cloudLogs = snapshot.docs.map(doc => doc.data());
                    isCloudConnected = true;
                    setDbStatus(true);
                    renderMediaRegistry();
                }, () => {
                    isCloudConnected = false;
                    setDbStatus(false);
                });
        } catch (err) {
            isCloudConnected = false;
            setDbStatus(false);
        }
    }

    function getRoleBadgeClass(role) {
        if (role === 'นักเรียน') return 'role-badge-student';
        if (role === 'ครู') return 'role-badge-teacher';
        if (role === 'บุคคลทั่วไป') return 'role-badge-public';
        return 'role-badge-guest';
    }

    let currentRoleFilter = 'all';

    function renderMediaRegistry() {
        const userLogs = getActiveNewLogs();
        const allLogs = getAllLogs();
        const tbody = document.getElementById('media-registry-tbody');
        const totalMediaEl = document.getElementById('stat-total-media');
        const totalUsesEl = document.getElementById('stat-total-uses');
        const logCountEl = document.getElementById('log-count-badge');

        if (!tbody) return;

        let totalUses = 0;
        const rowsHtml = MEDIA_CATALOG.map(media => {
            const extraCount = userLogs.filter(log => log.mediaId === media.id).length;
            const itemUses = media.baseUses + extraCount;
            totalUses += itemUses;

            return `
                <tr>
                    <td><span class="media-code">${escapeHtml(media.id)}</span></td>
                    <td class="media-title-cell">${escapeHtml(media.title)}</td>
                    <td>${escapeHtml(media.category)}<br><small style="color: var(--text-secondary);">ระดับชั้น: ${escapeHtml(media.grade)}</small></td>
                    <td style="white-space: nowrap;">${escapeHtml(media.createdDate)}</td>
                    <td><span class="use-count-pill">${itemUses} ครั้ง</span></td>
                    <td>${escapeHtml(media.note)}</td>
                    <td class="no-print">
                        <a href="${escapeHtml(media.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline media-launch-btn" data-media-id="${escapeHtml(media.id)}">
                            เปิดสื่อ <i class="fas fa-external-link-alt"></i>
                        </a>
                    </td>
                </tr>
            `;
        }).join('');

        tbody.innerHTML = rowsHtml;

        if (totalMediaEl) totalMediaEl.textContent = `${MEDIA_CATALOG.length} รายการ`;
        if (totalUsesEl) totalUsesEl.textContent = `${totalUses} ครั้ง`;
        if (logCountEl) logCountEl.textContent = String(allLogs.length);

        renderUsageLogs(currentRoleFilter);
    }

    function renderUsageLogs(filterRole) {
        const logTbody = document.getElementById('usage-log-tbody');
        if (!logTbody) return;

        const allLogs = getAllLogs();
        const filtered = filterRole === 'all'
            ? allLogs
            : allLogs.filter(item => item.role === filterRole);

        if (filtered.length === 0) {
            logTbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: var(--text-secondary);">ยังไม่มีข้อมูลการเข้าใช้งานในหมวดนี้</td></tr>';
            return;
        }

        logTbody.innerHTML = filtered.map(log => `
            <tr>
                <td style="white-space: nowrap;">${escapeHtml(log.timestamp)}</td>
                <td class="media-title-cell">${escapeHtml(log.mediaTitle)}</td>
                <td><span class="role-badge ${getRoleBadgeClass(log.role)}">${escapeHtml(log.role)}</span></td>
                <td>${escapeHtml(log.detail)}</td>
            </tr>
        `).join('');
    }

    // --- Modal Elements & Interaction ---
    const modal = document.getElementById('media-checkin-modal');
    const modalCloseBtn = document.getElementById('modal-close-btn');
    const modalMediaTitle = document.getElementById('modal-media-title');
    const roleButtons = document.querySelectorAll('.role-option');
    const checkinForm = document.getElementById('checkin-form');
    const fieldsContainer = document.getElementById('modal-fields-container');
    const nameInput = document.getElementById('checkin-name');
    const nameLabel = document.getElementById('checkin-name-label');
    const gradeGroup = document.getElementById('checkin-grade-group');
    const gradeSelect = document.getElementById('checkin-grade');
    const orgGroup = document.getElementById('checkin-org-group');
    const orgLabel = document.getElementById('checkin-org-label');
    const orgInput = document.getElementById('checkin-org');
    const guestNotice = document.getElementById('guest-notice');
    const quickGuestBtn = document.getElementById('quick-guest-btn');

    let selectedMedia = null;
    let selectedRole = 'นักเรียน';

    function updateModalRoleUI(role) {
        selectedRole = role;
        roleButtons.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.role === role);
        });

        if (role === 'แขก') {
            fieldsContainer.hidden = true;
            guestNotice.hidden = false;
            nameInput.required = false;
        } else {
            fieldsContainer.hidden = false;
            guestNotice.hidden = true;
            nameInput.required = true;

            if (role === 'นักเรียน') {
                nameLabel.textContent = 'ชื่อ - สกุล หรือชื่อเล่นนักเรียน';
                nameInput.placeholder = 'เช่น ด.ช.ธนกร หรือ ต้น';
                gradeGroup.hidden = false;
                orgGroup.hidden = true;
            } else if (role === 'ครู') {
                nameLabel.textContent = 'ชื่อ - สกุล คุณครู';
                nameInput.placeholder = 'เช่น ครูนภรัฐ อุดเต็น';
                gradeGroup.hidden = true;
                orgGroup.hidden = false;
                orgLabel.textContent = 'โรงเรียน / หน่วยงาน';
                orgInput.placeholder = 'เช่น โรงเรียนบ้านส้อเด่นพัฒนา';
            } else {
                nameLabel.textContent = 'ชื่อผู้เข้าใช้งาน';
                nameInput.placeholder = 'ระบุชื่อของคุณ';
                gradeGroup.hidden = true;
                orgGroup.hidden = false;
                orgLabel.textContent = 'สังกัด / วัตถุประสงค์ (ถ้ามี)';
                orgInput.placeholder = 'เช่น ผู้ปกครอง หรือ ศึกษาดูงาน';
            }
        }
    }

    function openCheckinModal(mediaId) {
        const media = MEDIA_CATALOG.find(item => item.id === mediaId);
        if (!media || !modal) return;

        selectedMedia = media;
        modalMediaTitle.textContent = `${media.id}: ${media.title}`;
        checkinForm.reset();
        updateModalRoleUI('นักเรียน');
        modal.classList.add('open');
        modal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
    }

    function closeCheckinModal() {
        if (!modal) return;
        modal.classList.remove('open');
        modal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
    }

    function recordAndOpenMedia(role, detail) {
        if (!selectedMedia) return;
        const targetUrl = selectedMedia.url;

        const newEntry = {
            timestamp: formatThaiDateTime(new Date()),
            mediaId: String(selectedMedia.id).slice(0, 10),
            mediaTitle: String(selectedMedia.title).slice(0, 150),
            role: role,
            detail: String(detail || '').slice(0, 200),
            createdAtMs: Date.now()
        };

        closeCheckinModal();
        window.open(targetUrl, '_blank', 'noopener,noreferrer');

        if (db) {
            db.collection('media_usage_logs').add(newEntry).catch(() => {
                const existing = loadUserLogs();
                existing.unshift(newEntry);
                saveUserLogs(existing);
                renderMediaRegistry();
            });
        } else {
            const existing = loadUserLogs();
            existing.unshift(newEntry);
            saveUserLogs(existing);
            renderMediaRegistry();
        }
    }

    document.addEventListener('click', (e) => {
        const launchBtn = e.target.closest('.media-launch-btn');
        if (launchBtn) {
            const mediaId = launchBtn.dataset.mediaId;
            if (mediaId) {
                e.preventDefault();
                openCheckinModal(mediaId);
            }
        }
    });

    roleButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            updateModalRoleUI(btn.dataset.role);
        });
    });

    if (modalCloseBtn) {
        modalCloseBtn.addEventListener('click', closeCheckinModal);
    }

    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                closeCheckinModal();
            }
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal && modal.classList.contains('open')) {
            closeCheckinModal();
        }
    });

    if (checkinForm) {
        checkinForm.addEventListener('submit', (e) => {
            e.preventDefault();
            if (!selectedMedia) return;

            if (selectedRole === 'แขก') {
                recordAndOpenMedia('แขก', 'ผู้เยี่ยมชมเว็บไซต์ (เข้าใช้งานด่วน)');
                return;
            }

            const name = nameInput.value.trim();
            if (!name) {
                nameInput.focus();
                return;
            }

            let detail = name;
            if (selectedRole === 'นักเรียน') {
                detail = `${name} (${gradeSelect.value})`;
            } else {
                const org = orgInput.value.trim();
                if (org) detail = `${name} (${org})`;
            }

            recordAndOpenMedia(selectedRole, detail);
        });
    }

    if (quickGuestBtn) {
        quickGuestBtn.addEventListener('click', () => {
            recordAndOpenMedia('แขก', 'ผู้เยี่ยมชมเว็บไซต์ (เข้าใช้งานด่วน)');
        });
    }

    // --- Usage Log Toggle & Role Filter ---
    const toggleLogsBtn = document.getElementById('btn-toggle-logs');
    const usageLogPanel = document.getElementById('usage-log-panel');
    const roleFilterBtns = document.querySelectorAll('.role-filter-btn');

    if (toggleLogsBtn && usageLogPanel) {
        toggleLogsBtn.addEventListener('click', () => {
            const willOpen = usageLogPanel.hidden;
            usageLogPanel.hidden = !willOpen;
        });
    }

    roleFilterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            currentRoleFilter = btn.dataset.filter || 'all';
            roleFilterBtns.forEach(b => b.classList.toggle('active', b === btn));
            renderUsageLogs(currentRoleFilter);
        });
    });

    // --- Print Registry PDF & Export CSV ---
    const printRegistryBtn = document.getElementById('btn-print-registry');
    const exportCsvBtn = document.getElementById('btn-export-csv');
    let wasLogPanelHiddenBeforePrint = true;

    if (printRegistryBtn) {
        printRegistryBtn.addEventListener('click', () => {
            if (usageLogPanel) {
                wasLogPanelHiddenBeforePrint = usageLogPanel.hidden;
                usageLogPanel.hidden = false;
            }
            document.body.classList.add('print-registry-only');
            window.print();
        });

        window.addEventListener('afterprint', () => {
            if (document.body.classList.contains('print-registry-only')) {
                document.body.classList.remove('print-registry-only');
                if (usageLogPanel) {
                    usageLogPanel.hidden = wasLogPanelHiddenBeforePrint;
                }
            }
        });
    }

    if (exportCsvBtn) {
        exportCsvBtn.addEventListener('click', () => {
            const userLogs = getActiveNewLogs();
            const allLogs = getAllLogs();
            const csvEscape = (val) => `"${String(val || '').replace(/"/g, '""')}"`;

            const lines = [];
            lines.push(['ส่วนที่ 1: ทะเบียนการสร้างสื่อและสถิติการใช้งาน'].map(csvEscape).join(','));
            lines.push(['รหัสสื่อ', 'ชื่อสื่อ / นวัตกรรม', 'ประเภท', 'ระดับชั้น', 'วันที่สร้าง', 'ยอดเข้าใช้ (ครั้ง)', 'ผลการใช้ / หมายเหตุ'].map(csvEscape).join(','));

            MEDIA_CATALOG.forEach(media => {
                const extra = userLogs.filter(log => log.mediaId === media.id).length;
                lines.push([
                    media.id,
                    media.title,
                    media.category,
                    media.grade,
                    media.createdDate,
                    media.baseUses + extra,
                    media.note
                ].map(csvEscape).join(','));
            });

            lines.push('');
            lines.push(['ส่วนที่ 2: บันทึกการเข้าใช้สื่อรายครั้ง'].map(csvEscape).join(','));
            lines.push(['วัน/เวลา', 'รหัสสื่อ', 'ชื่อสื่อ', 'ประเภทผู้ใช้', 'ชื่อ / รายละเอียด'].map(csvEscape).join(','));

            allLogs.forEach(log => {
                lines.push([
                    log.timestamp,
                    log.mediaId,
                    log.mediaTitle,
                    log.role,
                    log.detail
                ].map(csvEscape).join(','));
            });

            const csvContent = '\uFEFF' + lines.join('\r\n');
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'media_registry_kru_napharat.csv';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        });
    }

    renderMediaRegistry();
    initFirebaseRealtime();
});
