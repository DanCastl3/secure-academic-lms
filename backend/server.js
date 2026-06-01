// 1. IMPORTAR LIBRERÍAS
require('dotenv').config();

const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jose = require('jose');
const path = require('path');
const multer = require('multer');
const axios = require('axios');
const { TextEncoder } = require('util');
const JWE_SECRET_HEX = process.env.JWE_SECRET_HEX;
const JWE_SECRET = Buffer.from(JWE_SECRET_HEX, 'hex');
const JWE_ALG = 'dir';
const JWE_ENC = 'A256GCM';
const rateLimit = require('express-rate-limit');
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: {
        error: 'Demasiados intentos de inicio de sesión desde esta IP. Por favor, inténtalo de nuevo después de 15 minutos.'
    },
    standardHeaders: true,
    legacyHeaders: false,
});


// Lista de contraseñas comunes (las guardamos en minúsculas)
const commonPasswordList = [
    'password123!',
    'admin123!',
    'qwerty123!',
    'welcome123!',
    '12345678!',
    'password!',
    '123456!',
    'unach123!',
    'sistema123!',
    'contraseña123!',
    '12345678',
    'hola123!',
    'usuario123!',
    'bienvenido1!',
    'sistema123!',
    'administrador!',
    'fecha123!'
];

const { body, validationResult, matchedData } = require('express-validator');



const JWT_SECRET = process.env.JWT_SECRET;

// 2. CONFIGURACIÓN INICIAL
const app = express();
const port = 3001;

// 3. MIDDLEWARE
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// 4. CONFIGURACIÓN DE LA BASE DE DATOS
const dbConfig = {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
};


// =========================================================================
// == CONFIGURACIÓN DE MULTER (MANEJO DE ARCHIVOS) =========================
// =========================================================================

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/');
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const fileFilter = (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|pdf|doc|docx/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
        return cb(null, true);
    } else {
        cb(new Error('Error: ¡Tipo de archivo no permitido! Solo PDF, DOC(X), JPG o PNG.'));
    }
};

const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: { fileSize: 10 * 1024 * 1024 }
});


// =========================================================================
// == MIDDLEWARE DE AUTENTICACIÓN (ACTUALIZADO PARA EL FLUJO DE CAMBIO) ====
// =========================================================================
const DIAS_EXPIRACION_PWD = 90;
const CODIGO_CAMBIO_FORZADO = 412;


async function autenticarToken(req, res, next) {
    let connection;
    try {
        const token = req.headers.authorization?.split(' ')[1];
        if (!token) return res.status(403).json({ error: 'Token no proporcionado.' });

        const { payload: payloadDescifrado } = await jose.jwtDecrypt(token, JWE_SECRET);



        if (req.originalUrl === '/api/usuarios/verificar-codigo') {
            req.usuario = payloadDescifrado;
            return next();
        }

        if (req.originalUrl === '/api/usuarios/cambiar-forzado') {
            req.usuario = payloadDescifrado;
            return next();
        }


        connection = await mysql.createConnection(dbConfig);
        const [rows] = await connection.execute(
            'SELECT id_usuario, fecha_ultimo_cambio_pwd FROM uni_usuarios WHERE id_usuario = ?',
            [payloadDescifrado.id]
        );

        if (!rows || rows.length === 0) {
            return res.status(403).json({ error: 'Usuario del token no encontrado.' });
        }

        const usuarioDB = rows[0];
        let cambioForzado = false;

        if (!usuarioDB.fecha_ultimo_cambio_pwd) {
            cambioForzado = true;
        } else {
            const fechaLimite = new Date();
            fechaLimite.setDate(fechaLimite.getDate() - DIAS_EXPIRACION_PWD);
            const fechaCambio = new Date(usuarioDB.fecha_ultimo_cambio_pwd);
            if (fechaCambio < fechaLimite) cambioForzado = true;
        }

        if (cambioForzado) {
            return res.status(CODIGO_CAMBIO_FORZADO).json({
                error: 'Debe cambiar su contraseña.',
                code: 'PASSWORD_EXPIRED',
                payload: payloadDescifrado,
                necesitaCambioPwd: true
            });
        }

        req.usuario = payloadDescifrado;
        next();

    } catch (err) {
        console.error(err);
        return res.status(403).json({ error: 'Token inválido o expirado.' });
    } finally {
        if (connection) await connection.end();
    }
}



// =========================================================================
// == RUTAS DE AUTENTICACIÓN (Públicas) ====================================
// =========================================================================

// 5. ENDPOINT DE LOGIN (POST /api/login) - COMPLETO Y CORREGIDO
app.post('/api/login', loginLimiter, async (req, res) => {

    const { username, password } = req.body;
    const recaptchaToken = req.body['g-recaptcha-response'];

    if (!username || !password) {
        return res.status(400).json({ error: 'Usuario y contraseña son requeridos.' });
    }

    if (!recaptchaToken) {
        return res.status(400).json({ error: 'Por favor, verifica que no eres un robot.' });
    }

    try {
        const RECAPTCHA_SECRET_KEY = '6LeIxAcTAAAAAGG-vFI1TnK1VMV2wJNOR-jut-eC';

        const verifyUrl = `https://www.google.com/recaptcha/api/siteverify?secret=${RECAPTCHA_SECRET_KEY}&response=${recaptchaToken}`;
        const recaptchaResponse = await axios.post(verifyUrl);
        const { success } = recaptchaResponse.data;

        if (!success) {
            return res.status(400).json({ error: 'Falló la verificación de reCaptcha. Intenta de nuevo.' });
        }

    } catch (recaptchaError) {
        console.error("Error al verificar reCaptcha:", recaptchaError.message);
        return res.status(500).json({ error: 'Error interno al verificar reCaptcha.' });
    }

    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
        const sqlQuery = 'SELECT * FROM uni_usuarios WHERE username = ?';
        const [rows] = await connection.execute(sqlQuery, [username]);

        if (rows.length === 0) {
            await connection.end();
            return res.status(401).json({ error: 'Credenciales inválidas.' });
        }

        const usuario = rows[0];
        const AHORA = new Date();

        if (usuario.cuenta_bloqueada_hasta && new Date(usuario.cuenta_bloqueada_hasta) > AHORA) {
            await connection.end();
            const tiempoRestanteMs = new Date(usuario.cuenta_bloqueada_hasta) - AHORA;
            const minutosRestantes = Math.ceil(tiempoRestanteMs / (1000 * 60));
            return res.status(429).json({
                error: `Demasiados intentos fallidos. Tu cuenta está bloqueada temporalmente. Intenta de nuevo en ${minutosRestantes} minuto(s).`
            });
        }

        const passwordCoincide = await bcrypt.compare(password, usuario.password_hash);
        const MAX_INTENTOS_FALLIDOS = 5;

        if (!passwordCoincide) {
            const nuevosIntentos = (usuario.intentos_fallidos || 0) + 1;
            let queryActualizar = '';
            let paramsActualizar = [];
            let mensajeBloqueo = 'Credenciales inválidas.';

            if (nuevosIntentos >= MAX_INTENTOS_FALLIDOS) {
                const contadorBloqueosActual = usuario.contador_bloqueos || 0;
                const nuevoContadorBloqueos = contadorBloqueosActual + 1;
                let tiempoBloqueoMinutos;

                if (nuevoContadorBloqueos === 1) { tiempoBloqueoMinutos = 5; }
                else if (nuevoContadorBloqueos === 2) { tiempoBloqueoMinutos = 10; }
                else { tiempoBloqueoMinutos = 20; }

                const fechaBloqueo = new Date(AHORA.getTime() + tiempoBloqueoMinutos * 60000);
                queryActualizar = 'UPDATE uni_usuarios SET intentos_fallidos = ?, cuenta_bloqueada_hasta = ?, contador_bloqueos = ? WHERE id_usuario = ?';
                paramsActualizar = [nuevosIntentos, fechaBloqueo, nuevoContadorBloqueos, usuario.id_usuario];
                mensajeBloqueo = `Demasiados intentos fallidos. Tu cuenta ha sido bloqueada por ${tiempoBloqueoMinutos} minutos.`;
                console.warn(`Usuario ${username} bloqueado (vez ${nuevoContadorBloqueos}) hasta ${fechaBloqueo.toISOString()}`);
            } else {
                queryActualizar = 'UPDATE uni_usuarios SET intentos_fallidos = ? WHERE id_usuario = ?';
                paramsActualizar = [nuevosIntentos, usuario.id_usuario];
            }
            await connection.execute(queryActualizar, paramsActualizar);
            await connection.end();
            const statusRespuesta = (nuevosIntentos >= MAX_INTENTOS_FALLIDOS) ? 429 : 401;
            return res.status(statusRespuesta).json({ error: mensajeBloqueo });
        }

        if (usuario.intentos_fallidos > 0 || usuario.cuenta_bloqueada_hasta || usuario.contador_bloqueos > 0) {
            await connection.execute(
                'UPDATE uni_usuarios SET intentos_fallidos = 0, cuenta_bloqueada_hasta = NULL, contador_bloqueos = 0 WHERE id_usuario = ?',
                [usuario.id_usuario]
            );
        }

        try {
            const auditSql = `
                INSERT INTO uni_auditoria 
                    (usuario, tipo_operacion, tabla_afectada, mensaje_critico, critical)
                VALUES
                    (?, 'LOGIN', 'uni_usuarios', 'Inicio de sesión exitoso', 0);
            `;
            await connection.execute(auditSql, [usuario.username]);
        } catch (auditError) {
            console.error("Error al guardar log de auditoría de login:", auditError);
        }

        // (Lógica de verificación de email solo para alumnos)
        if (usuario.rol === 'ALUMNO' && usuario.email_verificado === 0) {
            const payloadTemporal = {
                id: usuario.id_usuario,
                username: usuario.username,
                tipo: "verificacion_email"
            };

            const tokenVerificacion = await new jose.EncryptJWT(payloadTemporal)
                .setProtectedHeader({ alg: JWE_ALG, enc: JWE_ENC })
                .setIssuedAt()
                .setExpirationTime('15m')
                .encrypt(JWE_SECRET);

            await connection.end();

            return res.status(401).json({
                error: 'Tu cuenta de alumno aún no está verificada. Por favor, ingresa el código que te proporcionó el administrador.',
                necesitaVerificacion: true,
                token: tokenVerificacion
            });
        }


        const fechaUltimoCambio = new Date(usuario.fecha_ultimo_cambio_pwd);
        const diasVigencia = 30;
        const hoy = new Date();
        const diffDias = (hoy - fechaUltimoCambio) / (1000 * 60 * 60 * 24);

        if ((usuario.rol === 'ALUMNO' || usuario.rol === 'PROFESOR') && diffDias > diasVigencia) {
            const payloadTemporal = {
                id: usuario.id_usuario,
                username: usuario.username,
                rol: usuario.rol,
                cve_relacionada: usuario.cve_relacionada,
                tipo: "cambio_password"
            };
            const tokenTemporal = await new jose.EncryptJWT(payloadTemporal)
                .setProtectedHeader({ alg: JWE_ALG, enc: JWE_ENC })
                .setIssuedAt()
                .setExpirationTime('15m')
                .encrypt(JWE_SECRET);

            await connection.end();
            return res.status(403).json({
                error: 'Contraseña expirada. Debes actualizarla.',
                cambiarContrasena: true,
                usuarioId: usuario.id_usuario,
                rol: usuario.rol,
                token: tokenTemporal
            });
        }

        const payloadJWE = { id: usuario.id_usuario, username: usuario.username, rol: usuario.rol, cve_relacionada: usuario.cve_relacionada };
        const token = await new jose.EncryptJWT(payloadJWE)
            .setProtectedHeader({ alg: JWE_ALG, enc: JWE_ENC })
            .setIssuedAt()
            .setExpirationTime('1h')
            .encrypt(JWE_SECRET);

        res.json({
            mensaje: 'Login exitoso',
            token: token,
            usuario: {
                id: usuario.id_usuario,
                username: usuario.username,
                rol: usuario.rol,
                cve_relacionada: usuario.cve_relacionada
            }
        });

        return;

    } catch (error) {
        console.error("Error en la lógica de login:", error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});



// =========================================================================
// == RUTAS DE GESTIÓN DE ALUMNOS (Admin) ==================================
// =========================================================================

// 6. ENDPOINT REGISTRAR ALUMNO (ACTUALIZADO con Código de Verificación)
app.post('/api/alumnos',
    autenticarToken,
    [
        body('matricula').notEmpty().withMessage('La matrícula es obligatoria.').trim().escape(),
        body('nombres').notEmpty().withMessage('El nombre es obligatorio.').trim().escape(),
        body('ape_pat').notEmpty().withMessage('El apellido paterno es obligatorio.').trim().escape(),
        body('ape_mat').optional().trim().escape(),
        body('email').isEmail().withMessage('Debe ser un email válido.').normalizeEmail(),
        body('password')
            .isLength({ min: 8 }).withMessage('La contraseña debe tener al menos 8 caracteres.')
            .custom((value, { req }) => {
                const password = value.toLowerCase();
                const forbiddenWords = [];
                if (req.body.email) forbiddenWords.push(...req.body.email.split('@')[0].toLowerCase().split(/[^a-z0-9]+/));
                if (req.body.nombres) forbiddenWords.push(...req.body.nombres.toLowerCase().split(' '));
                if (req.body.ape_pat) forbiddenWords.push(req.body.ape_pat.toLowerCase());
                if (req.body.matricula) forbiddenWords.push(req.body.matricula.toLowerCase());
                const finalList = forbiddenWords.filter(word => word.length > 3);
                for (const word of finalList) {
                    if (password.includes(word)) {
                        throw new Error('La contraseña no debe contener información personal (nombre, email o matrícula).');
                    }
                }
                return true;
            })
            .custom(value => {
                if (commonPasswordList.includes(value.toLowerCase())) {
                    throw new Error('Esa contraseña es demasiado común. Por favor, elige una más segura.');
                }
                return true;
            }),
        body('cve_carrera').notEmpty().withMessage('La carrera es obligatoria.'),
        body('id_dependencia').notEmpty().withMessage('La dependencia es obligatoria.'),
        body('fec_nacimiento').optional({ checkFalsy: true }).isISO8601().toDate()
    ],
    async (req, res) => {

        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const data = matchedData(req);
        const { matricula, nombres, ape_pat, ape_mat, email, password, cve_carrera, id_dependencia, curp, genero, telefono, celular, direccion, colonia, municipio, estado, fec_nacimiento } = data;


        // 1. Generar un código aleatorio de 6 dígitos
        const codigoVerificacion = Math.floor(100000 + Math.random() * 900000).toString();


        let connection;
        try {
            connection = await mysql.createConnection(dbConfig);
            await connection.beginTransaction();

            const saltRounds = 10;
            const password_hash = await bcrypt.hash(password, saltRounds);

            const alumnoQuery = `INSERT INTO uni_alumnos (matricula, ape_pat, ape_mat, nombres, curp, genero, estado, municipio, colonia, direccion, telefono, celular, email, fec_nacimiento, id_dependencia, cve_carrera) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`;
            await connection.execute(alumnoQuery, [matricula, ape_pat, ape_mat, nombres, curp || null, genero || null, estado || null, municipio || null, colonia || null, direccion || null, telefono || null, celular || null, email, fec_nacimiento || null, id_dependencia, cve_carrera]);


            const usuarioQuery = `
                INSERT INTO uni_usuarios 
                    (username, password_hash, rol, cve_relacionada, fecha_ultimo_cambio_pwd, codigo_verificacion) 
                VALUES (?, ?, 'ALUMNO', ?, NULL, ?);
            `;
            await connection.execute(usuarioQuery, [email, password_hash, matricula, codigoVerificacion]);

            await connection.commit();


            res.status(201).json({
                mensaje: 'Alumno registrado exitosamente.',
                codigo_verificacion: codigoVerificacion
            });

        } catch (error) {
            if (connection) await connection.rollback();
            console.error("Error al registrar alumno:", error);
            if (error.code === 'ER_DUP_ENTRY') {
                res.status(409).json({ error: 'La matrícula o el email ya existen.' });
            } else {
                res.status(500).json({ error: 'Error interno del servidor al registrar al alumno.' });
            }
        } finally {
            if (connection) await connection.end();
        }
    }
);

// 7. ENDPOINT VER TODOS ALUMNOS (GET /api/alumnos)
app.get('/api/alumnos', autenticarToken, async (req, res) => {
    const sqlQuery = `SELECT a.matricula, a.nombres, a.ape_pat, a.ape_mat, a.email, c.nombre_carrera, u.id_usuario, u.username FROM uni_alumnos a LEFT JOIN uni_carreras c ON a.cve_carrera = c.cve_carrera LEFT JOIN uni_usuarios u ON a.matricula = u.cve_relacionada AND u.rol = 'ALUMNO' ORDER BY a.ape_pat, a.ape_mat, a.nombres;`;
    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
        const [rows] = await connection.execute(sqlQuery);
        res.json(rows);
    } catch (error) {
        console.error("Error obtener alumnos:", error);
        res.status(500).json({ error: 'Error interno.' });
    } finally {
        if (connection) await connection.end();
    }
});

// 21. ENDPOINT "MI DASHBOARD" (GET /api/alumnos/mi-dashboard)
app.get('/api/alumnos/mi-dashboard', autenticarToken, async (req, res) => {

    if (req.usuario.rol !== 'ALUMNO') {
        return res.status(403).json({ error: 'Acceso denegado. Esta ruta es solo para alumnos.' });
    }

    const matricula = req.usuario.cve_relacionada;
    let connection;

    try {
        connection = await mysql.createConnection(dbConfig);

        const perfilQuery = `
            SELECT 
                a.nombres, a.ape_pat, a.ape_mat,
                c.nombre_carrera,
                d.nombre_dependencia 
            FROM uni_alumnos a
            LEFT JOIN uni_carreras c ON a.cve_carrera = c.cve_carrera
            LEFT JOIN uni_dependencias d ON a.id_dependencia = d.id_dependencia
            WHERE a.matricula = ?;
        `;
        const [perfilResult] = await connection.execute(perfilQuery, [matricula]);


        const promedioQuery = `
            SELECT AVG(calificacion) AS promedio_general
            FROM uni_kardex
            WHERE matricula = ? AND calificacion IS NOT NULL;
        `;
        const [promedioResult] = await connection.execute(promedioQuery, [matricula]);


        const creditosQuery = `
            SELECT SUM(m.creditos) AS creditos_acumulados
            FROM uni_kardex k
            JOIN uni_grupos g ON k.cve_grupo = g.cve_grupo
            JOIN uni_materias m ON g.cve_materia = m.cve_materia
            WHERE k.matricula = ? AND k.calificacion >= 60;
        `;
        const [creditosResult] = await connection.execute(creditosQuery, [matricula]);


        if (perfilResult.length === 0) {
            return res.status(404).json({ error: 'Perfil de alumno no encontrado.' });
        }

        const dashboardData = {
            perfil: perfilResult[0],
            promedio_general: parseFloat(promedioResult[0].promedio_general || 0).toFixed(2),
            creditos_acumulados: parseInt(creditosResult[0].creditos_acumulados || 0),
        };

        res.json(dashboardData);

    } catch (error) {
        console.error("Error al obtener dashboard del alumno:", error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});

// =========================================================================
// == RUTA DEL PERFIL DE ALUMNO ============================================
// =========================================================================
// 22. ENDPOINT "MI PERFIL" (GET /api/alumnos/mi-perfil)
app.get('/api/alumnos/mi-perfil', autenticarToken, async (req, res) => {

    if (req.usuario.rol !== 'ALUMNO') {
        return res.status(403).json({ error: 'Acceso denegado. Esta ruta es solo para alumnos.' });
    }

    const matricula = req.usuario.cve_relacionada;
    let connection;

    try {
        connection = await mysql.createConnection(dbConfig);

        const perfilQuery = `
            SELECT 
                a.matricula, a.nombres, a.ape_pat, a.ape_mat,
                a.email, a.curp, a.telefono, a.celular,
                c.nombre_carrera,
                d.nombre_dependencia 
            FROM uni_alumnos a
            LEFT JOIN uni_carreras c ON a.cve_carrera = c.cve_carrera
            LEFT JOIN uni_dependencias d ON a.id_dependencia = d.id_dependencia
            WHERE a.matricula = ?;
        `;
        const [perfilResult] = await connection.execute(perfilQuery, [matricula]);

        if (perfilResult.length === 0) {
            return res.status(404).json({ error: 'Perfil de alumno no encontrado.' });
        }

        res.json(perfilResult[0]);

    } catch (error) {
        console.error("Error al obtener el perfil del alumno:", error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});


// =========================================================================
// == RUTA MIS MATERIAS (ALUMNO) ===========================================
// =========================================================================
// 23. ENDPOINT "MIS MATERIAS" (GET /api/alumnos/mis-materias)

app.get('/api/alumnos/mis-materias', autenticarToken, async (req, res) => {

    if (req.usuario.rol !== 'ALUMNO') {
        return res.status(403).json({ error: 'Acceso denegado. Esta ruta es solo para alumnos.' });
    }

    const matricula = req.usuario.cve_relacionada;
    let connection;

    try {
        connection = await mysql.createConnection(dbConfig);

        const materiasQuery = `
            SELECT 
                k.semestre,
                m.descripcion AS nombre_materia,
                CONCAT(p.nombre, ' ', p.ape_pat, ' ', IFNULL(p.ape_mat, '')) AS nombre_profesor,
                k.calificacion  -- <-- AÑADIMOS LA CALIFICACIÓN
            FROM uni_kardex k
            JOIN uni_grupos g ON k.cve_grupo = g.cve_grupo
            JOIN uni_materias m ON g.cve_materia = m.cve_materia
            LEFT JOIN uni_profesor p ON g.cve_profesor = p.cve_profesor
            WHERE 
                k.matricula = ? 
            ORDER BY 
                k.semestre, m.descripcion;
        `;

        const [materias] = await connection.execute(materiasQuery, [matricula]);

        res.json(materias);

    } catch (error) {
        console.error("Error al obtener las materias del alumno:", error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});


// 8. ENDPOINT VER UN ALUMNO (GET /api/alumnos/:matricula)
app.get('/api/alumnos/:matricula', autenticarToken, async (req, res) => {
    const { matricula } = req.params;
    const sqlQuery = `SELECT a.*, c.nombre_carrera, d.nombre_dependencia FROM uni_alumnos a LEFT JOIN uni_carreras c ON a.cve_carrera = c.cve_carrera LEFT JOIN uni_dependencias d ON a.id_dependencia = d.id_dependencia WHERE a.matricula = ?;`;
    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
        const [rows] = await connection.execute(sqlQuery, [matricula]);
        if (rows.length === 0) {
            res.status(404).json({ error: `Alumno ${matricula} no encontrado.` });
        } else {
            res.json(rows[0]);
        }
    } catch (error) {
        console.error("Error obtener alumno:", error);
        res.status(500).json({ error: 'Error interno.' });
    } finally {
        if (connection) await connection.end();
    }
});

// 9. ENDPOINT EDITAR ALUMNO (PUT /api/alumnos/:matricula) - ¡ACTUALIZADO CON TRANSACCIÓN!
app.put('/api/alumnos/:matricula',
    autenticarToken,
    [
        body('nombres').notEmpty().withMessage('El nombre es obligatorio.').trim().escape(),
        body('ape_pat').notEmpty().withMessage('El apellido paterno es obligatorio.').trim().escape(),
        body('ape_mat').optional().trim().escape(),
        body('email').isEmail().withMessage('Debe ser un email válido.').normalizeEmail(),
        body('cve_carrera').notEmpty().withMessage('La carrera es obligatoria.'),
        body('id_dependencia').notEmpty().withMessage('La dependencia es obligatoria.'),
        body('curp').optional().trim().escape(),
        body('genero').optional().trim().escape(),
        body('telefono').optional().trim().escape(),
        body('celular').optional().trim().escape(),
        body('direccion').optional().trim().escape(),
        body('colonia').optional().trim().escape(),
        body('municipio').optional().trim().escape(),
        body('estado').optional().trim().escape(),
        body('fec_nacimiento').optional({ checkFalsy: true }).isISO8601().toDate()
    ],
    async (req, res) => {

        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { matricula } = req.params;
        const data = matchedData(req);
        const { nombres, ape_pat, ape_mat, email, cve_carrera, id_dependencia, curp, genero, telefono, celular, direccion, colonia, municipio, estado, fec_nacimiento } = data;

        let connection;
        try {
            connection = await mysql.createConnection(dbConfig);
            await connection.beginTransaction();

            const alumnoQuery = `UPDATE uni_alumnos SET nombres = ?, ape_pat = ?, ape_mat = ?, email = ?, cve_carrera = ?, id_dependencia = ?, curp = ?, genero = ?, telefono = ?, celular = ?, direccion = ?, colonia = ?, municipio = ?, estado = ?, fec_nacimiento = ? WHERE matricula = ?;`;
            const [alumnoResult] = await connection.execute(alumnoQuery, [nombres, ape_pat, ape_mat || null, email, cve_carrera, id_dependencia, curp || null, genero || null, telefono || null, celular || null, direccion || null, colonia || null, municipio || null, estado || null, fec_nacimiento || null, matricula]);

            const usuarioQuery = `UPDATE uni_usuarios SET username = ? WHERE rol = 'ALUMNO' AND cve_relacionada = ?;`;
            await connection.execute(usuarioQuery, [email, matricula]);

            await connection.commit();

            if (alumnoResult.affectedRows > 0) {
                res.json({ mensaje: `Alumno ${matricula} actualizado.` });
            } else {
                res.status(404).json({ error: `Alumno ${matricula} no encontrado.` });
            }

        } catch (error) {
            if (connection) await connection.rollback();
            console.error("Error actualizar alumno:", error);

            if (error.code === 'ER_DUP_ENTRY') {
                res.status(409).json({ error: 'El email ya está en uso por otro usuario.' });
            } else {
                res.status(500).json({ error: 'Error interno al actualizar al alumno.' });
            }
        } finally {
            if (connection) await connection.end();
        }
    }
);

// 10. ENDPOINT ELIMINAR ALUMNO (DELETE /api/alumnos/:matricula)
app.delete('/api/alumnos/:matricula', autenticarToken, async (req, res) => {
    const { matricula } = req.params;
    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
        await connection.beginTransaction();

        const userDeleteQuery = `DELETE FROM uni_usuarios WHERE rol = 'ALUMNO' AND cve_relacionada = ?`;
        await connection.execute(userDeleteQuery, [matricula]);

        const alumnoDeleteQuery = `DELETE FROM uni_alumnos WHERE matricula = ?`;
        const [result] = await connection.execute(alumnoDeleteQuery, [matricula]);

        await connection.commit();

        if (result.affectedRows > 0) {
            res.json({ mensaje: `Alumno ${matricula} eliminado.` });
        } else {
            res.status(404).json({ error: `Alumno ${matricula} no encontrado.` });
        }
    } catch (error) {
        if (connection) await connection.rollback();
        console.error("Error eliminar alumno:", error);
        res.status(500).json({ error: 'Error interno.' });
    } finally {
        if (connection) await connection.end();
    }
});

// =========================================================================
// == RUTAS DE GESTIÓN DE PROFESORES (Admin) ===============================
// =========================================================================



// 12. ENDPOINT VER TODOS PROFESORES (GET /api/profesores)
app.get('/api/profesores', autenticarToken, async (req, res) => {
    const sqlQuery = `
        SELECT
            p.cve_profesor, p.nombre, p.ape_pat, p.ape_mat, p.email,
            d.nombre_dependencia, u.id_usuario, u.username
        FROM uni_profesor p
        LEFT JOIN uni_dependencias d ON p.cve_dependencia = d.id_dependencia
        LEFT JOIN uni_usuarios u ON p.cve_profesor = u.cve_relacionada AND u.rol = 'PROFESOR'
        ORDER BY p.ape_pat, p.ape_mat, p.nombre;
    `;
    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
        const [rows] = await connection.execute(sqlQuery);
        res.json(rows);
    } catch (error) {
        console.error("Error al obtener profesores:", error);
        res.status(500).json({ error: 'Error interno.' });
    } finally {
        if (connection) await connection.end();
    }
});

// =========================================================================
// == RUTA DEL DASHBOARD DE PROFESOR =======================================
// =========================================================================
// 16-B. ENDPOINT "MI DASHBOARD" (GET /api/profesores/mi-dashboard)
app.get('/api/profesores/mi-dashboard', autenticarToken, async (req, res) => {

    if (req.usuario.rol !== 'PROFESOR') {
        return res.status(403).json({ error: 'Acceso denegado. Esta ruta es solo para profesores.' });
    }

    const cve_profesor = req.usuario.cve_relacionada;
    let connection;

    try {
        connection = await mysql.createConnection(dbConfig);

        const perfilQuery = `
            SELECT 
                p.nombre, p.ape_pat, p.ape_mat, p.email,
                d.nombre_dependencia 
            FROM uni_profesor p
            LEFT JOIN uni_dependencias d ON p.cve_dependencia = d.id_dependencia
            WHERE p.cve_profesor = ?;
        `;
        const [perfilResult] = await connection.execute(perfilQuery, [cve_profesor]);

        const materiasQuery = `
            SELECT 
                g.cve_grupo,
                m.descripcion AS nombre_materia,
                c.nombre_carrera,
                (SELECT COUNT(*) FROM uni_kardex k WHERE k.cve_grupo = g.cve_grupo) AS total_alumnos
            FROM uni_grupos g
            JOIN uni_materias m ON g.cve_materia = m.cve_materia
            LEFT JOIN uni_carreras c ON g.cve_carrera = c.cve_carrera
            WHERE g.cve_profesor = ?
            ORDER BY c.nombre_carrera, m.descripcion;
        `;
        const [materiasResult] = await connection.execute(materiasQuery, [cve_profesor]);

        if (perfilResult.length === 0) {
            return res.status(404).json({ error: 'Perfil de profesor no encontrado.' });
        }

        const dashboardData = {
            perfil: perfilResult[0],
            materias: materiasResult || []
        };

        res.json(dashboardData);

    } catch (error) {
        console.error("Error al obtener dashboard del profesor:", error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});


// =========================================================================
// == RUTA DEL PERFIL DE PROFESOR ==========================================
// =========================================================================
// 16-C. ENDPOINT "MI PERFIL" (GET /api/profesores/mi-perfil)
app.get('/api/profesores/mi-perfil', autenticarToken, async (req, res) => {

    if (req.usuario.rol !== 'PROFESOR') {
        return res.status(403).json({ error: 'Acceso denegado. Esta ruta es solo para profesores.' });
    }

    const cve_profesor = req.usuario.cve_relacionada;
    let connection;

    try {
        connection = await mysql.createConnection(dbConfig);

        const perfilQuery = `
            SELECT 
                p.cve_profesor, p.nombre, p.ape_pat, p.ape_mat,
                p.email, p.telefono,
                d.nombre_dependencia 
            FROM uni_profesor p
            LEFT JOIN uni_dependencias d ON p.cve_dependencia = d.id_dependencia
            WHERE p.cve_profesor = ?;
        `;
        const [perfilResult] = await connection.execute(perfilQuery, [cve_profesor]);

        if (perfilResult.length === 0) {
            return res.status(404).json({ error: 'Perfil de profesor no encontrado.' });
        }

        res.json(perfilResult[0]);

    } catch (error) {
        console.error("Error al obtener el perfil del profesor:", error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});


// 16-D. ENDPOINT "CREAR TAREA" (POST /api/profesor/crear-tarea)
// =========================================================================
// == RUTA CREAR TAREA (Profesor) 
// =========================================================================
app.post('/api/profesor/crear-tarea', autenticarToken, (req, res) => {

    const uploadHandler = upload.single('archivoTarea');

    uploadHandler(req, res, async (err) => {

        if (err) {
            if (err instanceof multer.MulterError) {
                if (err.code === 'LIMIT_FILE_SIZE') {
                    return res.status(400).json({ error: 'Error: El archivo es demasiado grande (Máx. 10MB).' });
                }
            } else if (err) {
                return res.status(400).json({ error: err.message });
            }
        }



        if (req.usuario.rol !== 'PROFESOR') {
            return res.status(403).json({ error: 'Acceso denegado.' });
        }

        const { cve_grupo, titulo, descripcion, fecha_limite } = req.body;
        const ruta_archivo_maestro = req.file ? req.file.path : null;

        if (!cve_grupo || !titulo || !fecha_limite) {
            return res.status(400).json({ error: 'Faltan datos obligatorios (grupo, título, fecha límite).' });
        }

        let connection;
        try {
            connection = await mysql.createConnection(dbConfig);

            const sql = `
                INSERT INTO uni_tareas 
                    (cve_grupo, titulo, descripcion, fecha_limite, ruta_archivo_maestro)
                VALUES 
                    (?, ?, ?, ?, ?);
            `;

            await connection.execute(sql, [cve_grupo, titulo, descripcion, fecha_limite, ruta_archivo_maestro]);

            res.status(201).json({ mensaje: 'Tarea creada exitosamente.' });

        } catch (error) {
            console.error("Error al crear la tarea:", error);
            res.status(500).json({ error: 'Error interno del servidor.' });
        } finally {
            if (connection) await connection.end();
        }
    });
});


// =========================================================================
// == RUTA VER TAREAS CREADAS (Profesor) ===================================
// =========================================================================
// 16-E. ENDPOINT "MIS TAREAS CREADAS" (GET /api/profesor/mis-tareas)
app.get('/api/profesor/mis-tareas', autenticarToken, async (req, res) => {

    if (req.usuario.rol !== 'PROFESOR') {
        return res.status(403).json({ error: 'Acceso denegado.' });
    }

    const cve_profesor = req.usuario.cve_relacionada;
    let connection;

    try {
        connection = await mysql.createConnection(dbConfig);

        const tareasQuery = `
            SELECT 
                t.id_tarea,
                t.titulo,
                t.fecha_limite,
                m.descripcion AS nombre_materia,
                g.cve_grupo
            FROM uni_tareas t
            JOIN uni_grupos g ON t.cve_grupo = g.cve_grupo
            JOIN uni_materias m ON g.cve_materia = m.cve_materia
            WHERE g.cve_profesor = ?
            ORDER BY t.fecha_limite DESC;
        `;

        const [tareas] = await connection.execute(tareasQuery, [cve_profesor]);
        res.json(tareas);

    } catch (error) {
        console.error("Error al obtener las tareas creadas:", error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});


// =========================================================================
// == RUTAS PARA CALIFICAR ENTREGAS (Profesor) =============================
// =========================================================================

// RUTA 1: OBTENER LISTA DE ALUMNOS (CORREGIDA)
app.get('/api/profesor/tarea-entregas/:id_tarea', autenticarToken, async (req, res) => {
    if (req.usuario.rol !== 'PROFESOR') {
        return res.status(403).json({ error: 'Acceso denegado.' });
    }

    const { id_tarea } = req.params;
    const cve_profesor = req.usuario.cve_relacionada;
    let connection;

    try {
        connection = await mysql.createConnection(dbConfig);

        const [tareaRows] = await connection.execute(
            `SELECT t.titulo, t.puntos_max, m.descripcion AS nombre_materia
             FROM uni_tareas t
             JOIN uni_grupos g ON t.cve_grupo = g.cve_grupo
             JOIN uni_materias m ON g.cve_materia = m.cve_materia
             WHERE t.id_tarea = ? AND g.cve_profesor = ?`,
            [id_tarea, cve_profesor]
        );

        if (tareaRows.length === 0) {
            return res.status(404).json({ error: 'Tarea no encontrada o no asignada a este profesor.' });
        }


        const alumnosQuery = `
            SELECT 
                a.matricula,
                CONCAT(a.ape_pat, ' ', IFNULL(a.ape_mat, ''), ' ', a.nombres) AS nombre_completo,
                e.id_entrega,
                e.fecha_entrega,
                e.ruta_archivo_alumno,
                e.calificacion_obtenida,
                k.cve_kardex -- ¡ID Clave para actualizar!
            FROM uni_tareas t
            JOIN uni_kardex k ON t.cve_grupo = k.cve_grupo
            JOIN uni_alumnos a ON k.matricula = a.matricula
            LEFT JOIN uni_entregas e ON e.matricula = a.matricula AND e.id_tarea = t.id_tarea
            WHERE t.id_tarea = ?
            ORDER BY a.ape_pat, a.ape_mat, a.nombres;
        `;

        const [alumnos] = await connection.execute(alumnosQuery, [id_tarea]);

        res.json({
            infoTarea: tareaRows[0],
            entregas: alumnos
        });

    } catch (error) {
        console.error("Error al obtener entregas:", error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});

// RUTA 2: GUARDAR LA CALIFICACIÓN DE UNA ENTREGA
app.put('/api/profesor/calificar-entrega', autenticarToken, async (req, res) => {
    if (req.usuario.rol !== 'PROFESOR') {
        return res.status(403).json({ error: 'Acceso denegado.' });
    }

    const { id_entrega, calificacion } = req.body;

    if (!id_entrega || calificacion === null || calificacion === undefined) {
        return res.status(400).json({ error: 'Faltan datos (ID de entrega o calificación).' });
    }

    const califFloat = parseFloat(calificacion);
    if (isNaN(califFloat) || califFloat < 0 || califFloat > 100) {
        return res.status(400).json({ error: 'Calificación inválida. Debe ser un número entre 0 y 100.' });
    }

    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);

        const sql = `
            UPDATE uni_entregas 
            SET calificacion_obtenida = ? 
            WHERE id_entrega = ?;
        `;

        await connection.execute(sql, [califFloat, id_entrega]);

        res.json({ mensaje: 'Calificación guardada exitosamente.' });

    } catch (error) {
        console.error("Error al guardar calificación:", error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});

// =========================================================================
// == RUTA PARA CALIFICAR KARDEX (Profesor) ================================
// =========================================================================

// RUTA 1: OBTENER ALUMNOS DE UN GRUPO (DEL KARDEX)
app.get('/api/profesor/grupo/:cve_grupo', autenticarToken, async (req, res) => {
    if (req.usuario.rol !== 'PROFESOR') {
        return res.status(403).json({ error: 'Acceso denegado.' });
    }

    const { cve_grupo } = req.params;
    const cve_profesor = req.usuario.cve_relacionada;
    let connection;

    try {
        connection = await mysql.createConnection(dbConfig);

        const [grupoRows] = await connection.execute(
            `SELECT m.descripcion AS nombre_materia, c.nombre_carrera 
             FROM uni_grupos g
             JOIN uni_materias m ON g.cve_materia = m.cve_materia
             LEFT JOIN uni_carreras c ON g.cve_carrera = c.cve_carrera
             WHERE g.cve_grupo = ? AND g.cve_profesor = ?`,
            [cve_grupo, cve_profesor]
        );

        if (grupoRows.length === 0) {
            return res.status(404).json({ error: 'Grupo no encontrado o no asignado a este profesor.' });
        }

        const alumnosQuery = `
            SELECT 
                k.cve_kardex, -- ¡ID Clave para actualizar!
                a.matricula,
                CONCAT(a.ape_pat, ' ', IFNULL(a.ape_mat, ''), ' ', a.nombres) AS nombre_completo,
                k.calificacion
            FROM uni_kardex k
            JOIN uni_alumnos a ON k.matricula = a.matricula
            WHERE k.cve_grupo = ?
            ORDER BY a.ape_pat, a.ape_mat, a.nombres;
        `;
        const [alumnosRows] = await connection.execute(alumnosQuery, [cve_grupo]);

        res.json({
            grupoInfo: grupoRows[0],
            alumnos: alumnosRows
        });

    } catch (error) {
        console.error("Error al obtener lista de alumnos para calificar (Kardex):", error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});

// RUTA 3: GUARDAR LA CALIFICACIÓN FINAL (KARDEX)
app.put('/api/profesor/calificar-kardex', autenticarToken, async (req, res) => {
    if (req.usuario.rol !== 'PROFESOR') {
        return res.status(403).json({ error: 'Acceso denegado.' });
    }

    const { cve_kardex, calificacion } = req.body;

    if (cve_kardex === undefined || calificacion === null || calificacion === undefined) {
        return res.status(400).json({ error: 'Datos de calificación no válidos.' });
    }

    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);

        const sql = `
            UPDATE uni_kardex 
            SET calificacion = ? 
            WHERE cve_kardex = ?;
        `;

        const calif = (calificacion === '' || calificacion === null) ? null : parseFloat(calificacion);

        if (calif !== null && (isNaN(calif) || calif < 0 || calif > 100)) {
            throw new Error(`Calificación inválida: ${calificacion}`);
        }

        await connection.execute(sql, [calif, cve_kardex]);

        res.json({ mensaje: 'Calificación de Kardex actualizada.' });

    } catch (error) {
        console.error("Error al guardar calificación de Kardex:", error);
        res.status(500).json({ error: error.message || 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});


// =========================================================================
// == CONFIGURACIÓN DE MULTER (PARA ENTREGAS DE ALUMNOS) ===================
// =========================================================================
const entregasStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/entregas/');
    },
    filename: function (req, file, cb) {
        const matricula = req.usuario.cve_relacionada;
        const idTarea = req.body.id_tarea;
        cb(null, `${matricula}-${idTarea}-${file.originalname}`);
    }
});

const entregasFileFilter = (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|pdf|doc|docx|mp4|mov|avi|wmv/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
        return cb(null, true);
    } else {
        cb(new Error('Error: ¡Tipo de archivo no permitido! (Solo PDF, Word, Imágenes o Videos)'));
    }
};

const uploadEntrega = multer({
    storage: entregasStorage,
    fileFilter: entregasFileFilter,
    limits: { fileSize: 20 * 1024 * 1024 }
});



// =========================================================================
// == RUTAS DE CALIFICACIÓN (Profesor) =====================================
// =========================================================================

// RUTA 1: OBTENER LISTA DE ALUMNOS (¡ESTA ES LA CONSULTA CORRECTA!)
app.get('/api/profesor/tarea-entregas/:id_tarea', autenticarToken, async (req, res) => {
    if (req.usuario.rol !== 'PROFESOR') {
        return res.status(403).json({ error: 'Acceso denegado.' });
    }

    const { id_tarea } = req.params;
    const cve_profesor = req.usuario.cve_relacionada;
    let connection;

    try {
        connection = await mysql.createConnection(dbConfig);

        const [tareaRows] = await connection.execute(
            `SELECT t.titulo, t.puntos_max, m.descripcion AS nombre_materia
             FROM uni_tareas t
             JOIN uni_grupos g ON t.cve_grupo = g.cve_grupo
             JOIN uni_materias m ON g.cve_materia = m.cve_materia
             WHERE t.id_tarea = ? AND g.cve_profesor = ?`,
            [id_tarea, cve_profesor]
        );

        if (tareaRows.length === 0) {
            return res.status(404).json({ error: 'Tarea no encontrada o no asignada a este profesor.' });
        }

        const alumnosQuery = `
            SELECT 
                a.matricula,
                CONCAT(a.ape_pat, ' ', IFNULL(a.ape_mat, ''), ' ', a.nombres) AS nombre_completo,
                e.id_entrega,
                e.fecha_entrega,
                e.ruta_archivo_alumno,
                e.calificacion_obtenida
            FROM uni_kardex k -- 1. Empezamos por el Kardex (lista de alumnos)
            JOIN uni_alumnos a ON k.matricula = a.matricula
            -- 2. Hacemos LEFT JOIN con las entregas de ESA tarea
            LEFT JOIN uni_entregas e ON e.matricula = a.matricula AND e.id_tarea = ?
            -- 3. Filtramos solo los alumnos de ESE grupo
            WHERE k.cve_grupo = (SELECT cve_grupo FROM uni_tareas WHERE id_tarea = ?);
        `;

        const [alumnos] = await connection.execute(alumnosQuery, [id_tarea, id_tarea]);

        res.json({
            infoTarea: tareaRows[0],
            entregas: alumnos
        });

    } catch (error) {
        console.error("Error al obtener entregas:", error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});

// RUTA 2: GUARDAR LAS CALIFICACIONES (¡ESTA ES LA ÚNICA Y CORRECTA!)
app.put('/api/profesor/calificar-entrega', autenticarToken, async (req, res) => {
    if (req.usuario.rol !== 'PROFESOR') {
        return res.status(403).json({ error: 'Acceso denegado.' });
    }

    const { id_entrega, calificacion } = req.body;

    if (id_entrega === undefined || calificacion === null || calificacion === undefined) {
        return res.status(400).json({ error: 'Datos de calificación no válidos.' });
    }

    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);

        const sql = `
            UPDATE uni_entregas 
            SET calificacion_obtenida = ? 
            WHERE id_entrega = ?;
        `;

        const calif = (calificacion === '' || calificacion === null) ? null : parseFloat(calificacion);

        if (calif !== null && (isNaN(calif) || calif < 0 || calif > 100)) {
            throw new Error(`Calificación inválida: ${calificacion}`);
        }

        const [result] = await connection.execute(sql, [calif, id_entrega]);

        if (result.affectedRows === 0) {
            console.warn(`Intento de calificar id_entrega: ${id_entrega}, pero no se encontró.`);
        }

        res.json({ mensaje: 'Calificación actualizada exitosamente.' });

    } catch (error) {
        console.error("Error al guardar calificaciones:", error);
        res.status(500).json({ error: error.message || 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});

// 13. ENDPOINT VER UN PROFESOR (GET /api/profesores/:cve)
app.get('/api/profesores/:cve', autenticarToken, async (req, res) => {
    const { cve } = req.params;
    const cve_profesor = parseInt(cve);

    if (isNaN(cve_profesor)) {
        return res.status(400).json({ error: 'Clave inválida.' });
    }

    const sqlQuery = `SELECT p.*, d.nombre_dependencia FROM uni_profesor p LEFT JOIN uni_dependencias d ON p.cve_dependencia = d.id_dependencia WHERE p.cve_profesor = ?;`;
    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
        const [rows] = await connection.execute(sqlQuery, [cve_profesor]);
        if (rows.length === 0) {
            res.status(404).json({ error: `Profesor ${cve_profesor} no encontrado.` });
        } else {
            res.json(rows[0]);
        }
    } catch (error) {
        console.error("Error obtener profesor:", error);
        res.status(500).json({ error: 'Error interno.' });
    } finally {
        if (connection) await connection.end();
    }
});

// 14. ENDPOINT EDITAR PROFESOR (PUT /api/profesores/:cve) - ¡ACTUALIZADO CON TRANSACCIÓN!
app.put('/api/profesores/:cve',
    autenticarToken,
    [
        body('nombre').notEmpty().withMessage('El nombre es obligatorio.').trim().escape(),
        body('ape_pat').notEmpty().withMessage('El apellido paterno es obligatorio.').trim().escape(),
        body('ape_mat').optional().trim().escape(),
        body('email').isEmail().withMessage('Debe ser un email válido.').normalizeEmail(),
        body('cve_dependencia').notEmpty().withMessage('La dependencia es obligatoria.'),
        body('telefono').optional().trim().escape(),
    ],
    async (req, res) => {

        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { cve } = req.params;
        const cve_profesor = parseInt(cve);

        if (isNaN(cve_profesor)) {
            return res.status(400).json({ error: 'Clave inválida.' });
        }

        const data = matchedData(req);
        const { nombre, ape_pat, ape_mat, email, telefono, cve_dependencia } = data;

        let connection;
        try {
            connection = await mysql.createConnection(dbConfig);
            await connection.beginTransaction();

            const profesorQuery = `UPDATE uni_profesor SET nombre = ?, ape_pat = ?, ape_mat = ?, email = ?, telefono = ?, cve_dependencia = ? WHERE cve_profesor = ?;`;
            const [profesorResult] = await connection.execute(profesorQuery, [nombre, ape_pat, ape_mat || null, email, telefono || null, cve_dependencia, cve_profesor]);

            const usuarioQuery = `UPDATE uni_usuarios SET username = ? WHERE rol = 'PROFESOR' AND cve_relacionada = ?;`;
            await connection.execute(usuarioQuery, [email, cve_profesor]);

            await connection.commit();

            if (profesorResult.affectedRows > 0) {
                res.json({ mensaje: `Profesor ${cve_profesor} actualizado.` });
            } else {
                res.status(404).json({ error: `Profesor ${cve_profesor} no encontrado.` });
            }

        } catch (error) {
            if (connection) await connection.rollback();
            console.error("Error actualizar profesor:", error);

            if (error.code === 'ER_DUP_ENTRY') {
                res.status(409).json({ error: 'El email ya está en uso por otro usuario.' });
            } else {
                res.status(500).json({ error: 'Error interno al actualizar al profesor.' });
            }
        } finally {
            if (connection) await connection.end();
        }
    }
);

// 15. ENDPOINT ELIMINAR PROFESOR 
app.delete('/api/profesores/:cve', autenticarToken, async (req, res) => {
    const { cve } = req.params;
    const cve_profesor = parseInt(cve);

    if (isNaN(cve_profesor)) {
        return res.status(400).json({ error: 'Clave inválida.' });
    }

    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
        await connection.beginTransaction();

        const userDeleteQuery = `DELETE FROM uni_usuarios WHERE rol = 'PROFESOR' AND cve_relacionada = ?`;
        await connection.execute(userDeleteQuery, [cve_profesor]);

        const profesorDeleteQuery = `DELETE FROM uni_profesor WHERE cve_profesor = ?`;
        const [result] = await connection.execute(profesorDeleteQuery, [cve_profesor]);

        await connection.commit();

        if (result.affectedRows > 0) {
            res.json({ mensaje: `Profesor ${cve_profesor} eliminado.` });
        } else {
            res.status(404).json({ error: `Profesor ${cve_profesor} no encontrado.` });
        }
    } catch (error) {
        if (connection) await connection.rollback();
        console.error("Error eliminar profesor:", error);
        res.status(500).json({ error: 'Error interno.' });
    } finally {
        if (connection) await connection.end();
    }
});

// 16. ENDPOINT VER GRUPOS DE UN PROFESOR 
app.get('/api/profesores/:cve/grupos', autenticarToken, async (req, res) => {
    const { cve } = req.params;
    const cve_profesor = parseInt(cve);

    if (isNaN(cve_profesor)) {
        return res.status(400).json({ error: 'Clave inválida.' });
    }

    const sqlQuery = `SELECT g.cve_grupo, m.descripcion AS materia_nombre, c.nombre_carrera, d.nombre_dependencia FROM uni_grupos g JOIN uni_materias m ON g.cve_materia = m.cve_materia JOIN uni_carreras c ON g.cve_carrera = c.cve_carrera LEFT JOIN uni_dependencias d ON g.id_dependencia = d.id_dependencia WHERE g.cve_profesor = ? ORDER BY m.descripcion;`;
    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
        const [rows] = await connection.execute(sqlQuery, [cve_profesor]);
        res.json(rows);
    } catch (error) {
        console.error("Error obtener grupos:", error);
        res.status(500).json({ error: 'Error interno.' });
    } finally {
        if (connection) await connection.end();
    }
});


// =========================================================================
// 17. ENDPOINT CAMBIAR CONTRASEÑA FORZADO (PUT /api/usuarios/cambiar-forzado)
// =========================================================================

app.put('/api/usuarios/cambiar-forzado',
    autenticarToken,
    [
        body('nuevaPassword')
            .isLength({ min: 8 }).withMessage('La contraseña debe tener al menos 8 caracteres.')
            .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*])[A-Za-z\d!@#$%^&*]{8,}$/)
            .withMessage('La contraseña debe contener minúscula, mayúscula, número y símbolo.')

            .custom(value => {


                if (commonPasswordList.includes(value.toLowerCase())) {
                    throw new Error('Esa contraseña es demasiado común. Por favor, elige una más segura.');
                }
                return true;
            })

            .custom(async (value, { req }) => {
                const password = value.toLowerCase();
                const forbiddenWords = [];
                const { username, rol, cve_relacionada } = req.usuario;

                if (username) {
                    const usernamePart = username.split('@')[0].toLowerCase();
                    forbiddenWords.push(...usernamePart.split(/[^a-z0-9]+/));
                }
                if (cve_relacionada) {
                    forbiddenWords.push(cve_relacionada.toString().toLowerCase());
                }

                let connection;
                try {
                    connection = await mysql.createConnection(dbConfig);
                    if (rol === 'ALUMNO') {
                        const [rows] = await connection.execute(
                            'SELECT nombres, ape_pat, ape_mat FROM uni_alumnos WHERE matricula = ?', [cve_relacionada]
                        );
                        if (rows.length > 0) {
                            if (rows[0].nombres) forbiddenWords.push(...rows[0].nombres.toLowerCase().split(' '));
                            if (rows[0].ape_pat) forbiddenWords.push(rows[0].ape_pat.toLowerCase());
                            if (rows[0].ape_mat) forbiddenWords.push(rows[0].ape_mat.toLowerCase());
                        }
                    } else if (rol === 'PROFESOR') {
                        const [rows] = await connection.execute(
                            'SELECT nombre, ape_pat, ape_mat FROM uni_profesor WHERE cve_profesor = ?', [cve_relacionada]
                        );
                        if (rows.length > 0) {
                            if (rows[0].nombre) forbiddenWords.push(...rows[0].nombre.toLowerCase().split(' '));
                            if (rows[0].ape_pat) forbiddenWords.push(rows[0].ape_pat.toLowerCase());
                            if (rows[0].ape_mat) forbiddenWords.push(rows[0].ape_mat.toLowerCase());
                        }
                    }
                } catch (dbError) {
                    console.error("Error de BD en validador:", dbError);
                    throw new Error('Error al validar la contraseña contra la base de datos.');
                } finally {
                    if (connection) await connection.end();
                }

                const finalList = forbiddenWords.filter(word => word && word.length > 3);
                for (const word of finalList) {
                    if (password.includes(word)) {
                        throw new Error('La contraseña no debe contener información personal (nombre, email o matrícula).');
                    }
                }
                return true;
            }),

        body('confirmPassword').custom((value, { req }) => {
            if (value !== req.body.nuevaPassword) {
                throw new Error('Las contraseñas no coinciden.');
            }
            return true;
        })
    ],
    async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            const errorMsg = errors.array().map(e => e.msg).join(' ');
            return res.status(400).json({ error: errorMsg });
        }

        const { id: usuarioId, username, rol, cve_relacionada } = req.usuario;
        const { nuevaPassword } = req.body;

        let connection;
        try {
            connection = await mysql.createConnection(dbConfig);

            const [rows] = await connection.execute(
                'SELECT password_hash FROM uni_usuarios WHERE id_usuario = ?', [usuarioId]
            );

            if (rows.length === 0) {
                return res.status(404).json({ error: 'Usuario no encontrado.' });
            }
            const hashAntiguo = rows[0].password_hash;
            const esMismaContrasena = await bcrypt.compare(nuevaPassword, hashAntiguo);

            if (esMismaContrasena) {
                await connection.end();
                return res.status(400).json({
                    error: 'La nueva contraseña no puede ser igual a la anterior.'
                });
            }

            const saltRounds = 10;
            const nuevoPasswordHash = await bcrypt.hash(nuevaPassword, saltRounds);

            const updateQuery = `
                UPDATE uni_usuarios
                SET password_hash = ?, fecha_ultimo_cambio_pwd = NOW(), 
                    intentos_fallidos = 0, contador_bloqueos = 0
                WHERE id_usuario = ?;
            `;
            await connection.execute(updateQuery, [nuevoPasswordHash, usuarioId]);

            const payloadJWE = { id: usuarioId, username, rol, cve_relacionada };
            const nuevoTokenJWE = await new jose.EncryptJWT(payloadJWE)
                .setProtectedHeader({ alg: JWE_ALG, enc: JWE_ENC })
                .setIssuedAt().setExpirationTime('1h').encrypt(JWE_SECRET);

            res.json({
                mensaje: 'Contraseña actualizada con éxito.',
                token: nuevoTokenJWE,
                usuario: payloadJWE
            });

        } catch (error) {
            console.error("Error al forzar cambio de contraseña:", error);
            res.status(500).json({ error: 'Error interno del servidor.' });
        } finally {
            if (connection) await connection.end();
        }
    }
);
// =========================================================================
// == RUTA PARA VERIFICAR CÓDIGO DE EMAIL ==================================
// =========================================================================
// 17-B. ENDPOINT PARA VERIFICAR EL CÓDIGO DE 6 DÍGITOS
app.post('/api/usuarios/verificar-codigo', autenticarToken, async (req, res) => {

    const { codigo } = req.body;
    const { id: usuarioId } = req.usuario;

    if (!codigo) {
        return res.status(400).json({ error: 'El código no puede estar vacío.' });
    }

    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);

        const [rows] = await connection.execute(
            'SELECT codigo_verificacion, email_verificado FROM uni_usuarios WHERE id_usuario = ?',
            [usuarioId]
        );

        if (rows.length === 0) {
            return res.status(404).json({ error: 'Usuario no encontrado.' });
        }

        const usuario = rows[0];

        if (usuario.email_verificado === 1) {
            return res.status(400).json({ error: 'Esta cuenta ya fue verificada.' });
        }

        if (usuario.codigo_verificacion !== codigo) {
            return res.status(400).json({ error: 'Código incorrecto. Intenta de nuevo.' });
        }

        await connection.execute(
            'UPDATE uni_usuarios SET email_verificado = 1, codigo_verificacion = NULL WHERE id_usuario = ?',
            [usuarioId]
        );

        const [userRows] = await connection.execute(
            'SELECT id_usuario, username, rol, cve_relacionada FROM uni_usuarios WHERE id_usuario = ?',
            [usuarioId]
        );
        const usuarioCompleto = userRows[0];

        const payloadJWE = {
            id: usuarioCompleto.id_usuario,
            username: usuarioCompleto.username,
            rol: usuarioCompleto.rol,
            cve_relacionada: usuarioCompleto.cve_relacionada
        };

        const token = await new jose.EncryptJWT(payloadJWE)
            .setProtectedHeader({ alg: JWE_ALG, enc: JWE_ENC })
            .setIssuedAt()
            .setExpirationTime('1h')
            .encrypt(JWE_SECRET);

        res.json({
            mensaje: '¡Cuenta verificada!',
            token: token,
            usuario: payloadJWE
        });

    } catch (error) {
        console.error("Error al verificar código:", error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});

// =========================================================================
// == RUTAS DE GESTIÓN DE INSCRIPCIONES (Admin) ===========================
// =========================================================================

// RUTA 1: OBTENER MATERIAS FILTRADAS PARA INSCRIBIR (CORREGIDA)
app.get('/api/admin/materias-para-inscribir', autenticarToken, async (req, res) => {

    const { cve_carrera, id_dependencia, semestre } = req.query;

    if (cve_carrera !== '1' || id_dependencia !== '1' || semestre !== '8') {
        return res.json([]);
    }

    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);


        const materiasQuery = `
            SELECT 
                g.cve_grupo,
                m.cve_materia, 
                m.descripcion AS nombre_materia,
                m.creditos,
                CONCAT(p.nombre, ' ', p.ape_pat) AS nombre_profesor
            FROM uni_grupos g
            JOIN uni_materias m ON g.cve_materia = m.cve_materia
            -- Usamos LEFT JOIN por si un grupo AÚN no tiene profesor asignado
            LEFT JOIN uni_profesor p ON g.cve_profesor = p.cve_profesor
            WHERE 
                g.cve_carrera = ? 
                AND m.semestre = ?;
        `;

        // Pasamos cve_carrera y semestre a la consulta
        const [materias] = await connection.execute(materiasQuery, [cve_carrera, semestre]);

        res.json(materias);

    } catch (error) {
        console.error("Error al obtener materias para inscribir:", error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});

// =========================================================================
// == RUTAS DE GESTIÓN DE INSCRIPCIONES (Admin) ===================================
// =========================================================================

// RUTA 2: GUARDAR LA INSCRIPCIÓN
app.post('/api/admin/inscribir-alumno', autenticarToken, async (req, res) => {

    const { matricula, inscripciones } = req.body; // inscripciones será un array de { cve_grupo, semestre }

    if (!matricula || !inscripciones || !Array.isArray(inscripciones) || inscripciones.length === 0) {
        return res.status(400).json({ error: 'Datos de inscripción incompletos o inválidos.' });
    }

    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
        await connection.beginTransaction();


        const sql = `
            INSERT INTO uni_kardex (cve_grupo, matricula, semestre, calificacion)
            VALUES (?, ?, ?, NULL);
        `;

        let inscripcionesExitosas = 0;

        for (const item of inscripciones) {
            if (item.cve_grupo && item.semestre) {
                await connection.execute(sql, [item.cve_grupo, matricula, item.semestre]);
                inscripcionesExitosas++;
            }
        }

        await connection.commit();

        res.status(201).json({
            mensaje: `¡Alumno inscrito exitosamente en ${inscripcionesExitosas} materias!`
        });

    } catch (error) {
        if (connection) await connection.rollback();

        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: 'Error: El alumno ya está inscrito en una o más de estas materias.' });
        }

        console.error("Error al inscribir alumno:", error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});


// =========================================================================
// == RUTAS DE ADMINISTRACIÓN: AUDITORÍA ===================================
// =========================================================================

// 18. ENDPOINT VER LOGS AUDITORÍA (GET /api/auditoria) - CORREGIDO
app.get('/api/auditoria', autenticarToken, async (req, res) => {

    const sqlQuery = `
        (
            SELECT 
                id_audit AS id, 
                fecha, 
                usuario, 
                tipo_operacion, 
                tabla_afectada, 
                
                -- INICIA LÓGICA DE MENSAJE AMIGABLE
                CASE
                    WHEN mensaje_critico IS NOT NULL 
                        THEN mensaje_critico -- 1️⃣ Mostrar mensajes críticos primero
                    
                    -- --- SECCIÓN uni_kardex ---
                    WHEN tabla_afectada = 'uni_kardex' AND tipo_operacion = 'INSERT' 
                        THEN 'Alumno inscrito a una materia o grupo'
                    WHEN tabla_afectada = 'uni_kardex' AND tipo_operacion = 'DELETE' 
                        THEN 'Alumno dado de baja de una materia o grupo'
                    WHEN tabla_afectada = 'uni_kardex' AND tipo_operacion = 'UPDATE' 
                        THEN 'Actualización en el kardex (ej. calificación modificada)'
                    
                    -- --- SECCIÓN uni_alumnos ---
                    WHEN tabla_afectada = 'uni_alumnos' AND tipo_operacion = 'INSERT' 
                        THEN 'Nuevo alumno registrado'
                    WHEN tabla_afectada = 'uni_alumnos' AND tipo_operacion = 'DELETE' 
                        THEN 'Alumno eliminado del sistema'
                    WHEN tabla_afectada = 'uni_alumnos' AND tipo_operacion = 'UPDATE' 
                        THEN 'Datos del alumno actualizados'
                    
                    -- --- SECCIÓN uni_profesor ---
                    WHEN tabla_afectada = 'uni_profesor' AND tipo_operacion = 'INSERT' 
                        THEN 'Nuevo profesor registrado'
                    WHEN tabla_afectada = 'uni_profesor' AND tipo_operacion = 'DELETE' 
                        THEN 'Profesor eliminado del sistema'
                    WHEN tabla_afectada = 'uni_profesor' AND tipo_operacion = 'UPDATE' 
                        THEN 'Datos del profesor actualizados'
                    
                    -- --- CASO GENÉRICO ---
                    ELSE 
                        'Operación registrada'
                END AS mensaje,
                -- FIN DE LA LÓGICA
                
                CONCAT('Auditoría - Crítico:', IF(critical, ' SÍ', ' NO')) AS tipo_registro 
            FROM uni_auditoria
        )
        
        UNION ALL
        
        (
            SELECT 
                id_hist AS id, 
                fecha, 
                usuario, 
                'HISTORIAL' AS tipo_operacion, 
                tabla AS tabla_afectada, 
                motivo AS mensaje,
                'Historial - Dato Antiguo' AS tipo_registro
            FROM uni_historial
        )
        
        ORDER BY fecha DESC 
        LIMIT 200;
    `;

    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
        const [rows] = await connection.execute(sqlQuery);
        res.json(rows);

    } catch (error) {
        console.error("Error al obtener auditoría:", error);
        res.status(500).json({ error: 'Error interno.' });
    } finally {
        if (connection) await connection.end();
    }
});


// =========================================================================
// == RUTAS DE VISTAS DE ALUMNO ============================================
// =========================================================================

// 19. ENDPOINT VER KARDEX (GET /api/kardex/:matricula)
app.get('/api/kardex/:matricula', autenticarToken, async (req, res) => {
    const { matricula } = req.params;
    const sqlQuery = `SELECT m.descripcion AS materia_nombre, k.semestre, k.calificacion FROM uni_kardex k JOIN uni_grupos g ON k.cve_grupo = g.cve_grupo JOIN uni_materias m ON g.cve_materia = m.cve_materia WHERE k.matricula = ? ORDER BY k.semestre;`;

    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
        const [rows] = await connection.execute(sqlQuery, [matricula]);
        res.json(rows);
    } catch (error) {
        console.error("Error consultar kardex:", error);
        res.status(500).json({ error: 'Error interno.' });
    } finally {
        if (connection) await connection.end();
    }
});

// 20. ENDPOINT VER TAREAS (GET /api/tareas/:matricula)
app.get('/api/tareas/:matricula', autenticarToken, async (req, res) => {
    const { matricula } = req.params;
    const sqlQuery = `SELECT t.id_tarea, t.titulo, t.fecha_limite, m.descripcion AS materia_nombre, IF(e.id_entrega IS NOT NULL, 'Entregado', 'Pendiente') AS estado FROM uni_kardex k JOIN uni_grupos g ON k.cve_grupo = g.cve_grupo JOIN uni_materias m ON g.cve_materia = m.cve_materia JOIN uni_tareas t ON t.cve_grupo = g.cve_grupo LEFT JOIN uni_entregas e ON e.id_tarea = t.id_tarea AND e.matricula = k.matricula WHERE k.matricula = ? ORDER BY t.fecha_limite DESC;`;

    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
        const [rows] = await connection.execute(sqlQuery, [matricula]);
        const tareasJSON = rows.map(row => ({
            id_tarea: row.id_tarea,
            titulo: row.titulo,
            materia: row.materia_nombre,
            fecha_limite: row.fecha_limite,
            estado: row.estado
        }));
        res.json(tareasJSON);
    } catch (error) {
        console.error("Error consultar tareas:", error);
        res.status(500).json({ error: 'Error interno.' });
    } finally {
        if (connection) await connection.end();
    }
});

// =========================================================================
// == RUTAS DE VISTAS DE TAREAS (Alumno) ===================================
// =========================================================================

// RUTA 1: OBTENER DETALLE DE UNA TAREA ESPECÍFICA (CORREGIDA)
app.get('/api/tarea/detalle/:id_tarea', autenticarToken, async (req, res) => {
    if (req.usuario.rol !== 'ALUMNO') {
        return res.status(403).json({ error: 'Acceso denegado.' });
    }

    const { id_tarea } = req.params;

    const matricula = req.usuario.cve_relacionada;

    if (isNaN(parseInt(id_tarea))) {
        return res.status(400).json({ error: 'ID de tarea inválido.' });
    }

    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);

        const tareaQuery = `
            SELECT t.*, m.descripcion AS nombre_materia
            FROM uni_tareas t
            JOIN uni_grupos g ON t.cve_grupo = g.cve_grupo
            JOIN uni_materias m ON g.cve_materia = m.cve_materia
            WHERE t.id_tarea = ?
        `;
        const [tareaResult] = await connection.execute(tareaQuery, [id_tarea]);

        if (tareaResult.length === 0) {
            return res.status(404).json({ error: 'Tarea no encontrada.' });
        }

        const entregaQuery = `
            SELECT * FROM uni_entregas 
            WHERE id_tarea = ? AND matricula = ?
            ORDER BY fecha_entrega DESC
            LIMIT 1;
        `;
        const [entregaResult] = await connection.execute(entregaQuery, [id_tarea, matricula]);

        res.json({
            tarea: tareaResult[0],
            entrega: entregaResult[0] || null
        });

    } catch (error) {
        console.error("Error al obtener detalle de la tarea:", error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    } finally {
        if (connection) await connection.end();
    }
});

// RUTA 2: SUBIR UNA ENTREGA (TAREA DE ALUMNO) - CON VALIDACIÓN DE FECHA
app.post('/api/alumno/entregar-tarea', autenticarToken, (req, res) => {

    const uploadHandler = uploadEntrega.single('archivoEntrega');

    uploadHandler(req, res, async (err) => {

        if (err) {
        }
        if (!req.file) {
            return res.status(400).json({ error: 'No se subió ningún archivo.' });
        }

        if (req.usuario.rol !== 'ALUMNO') {
            return res.status(403).json({ error: 'Acceso denegado.' });
        }

        const { id_tarea } = req.body;
        const matricula = req.usuario.cve_relacionada;
        const ruta_archivo_alumno = req.file.path;

        if (!id_tarea) {
            return res.status(400).json({ error: 'Falta el ID de la tarea.' });
        }

        let connection;
        try {
            connection = await mysql.createConnection(dbConfig);

            const [tareaRows] = await connection.execute(
                'SELECT fecha_limite FROM uni_tareas WHERE id_tarea = ?',
                [id_tarea]
            );

            if (tareaRows.length === 0) {
                throw new Error('La tarea no existe.');
            }

            const fechaLimite = new Date(tareaRows[0].fecha_limite);
            const ahora = new Date();

            if (ahora > fechaLimite) {
                return res.status(400).json({ error: 'La fecha límite para esta entrega ya ha pasado.' });
            }

            const sql = `
                REPLACE INTO uni_entregas 
                    (id_tarea, matricula, fecha_entrega, ruta_archivo_alumno)
                VALUES 
                    (?, ?, NOW(), ?);
            `;

            await connection.execute(sql, [id_tarea, matricula, ruta_archivo_alumno]);

            res.status(201).json({ mensaje: '¡Tarea entregada exitosamente!' });

        } catch (error) {
            console.error("Error al guardar la entrega:", error);
            res.status(500).json({ error: error.message || 'Error interno del servidor.' });
        } finally {
            if (connection) await connection.end();
        }
    });
});

// =========================================================================
// == INICIAR EL SERVIDOR ==================================================
// =========================================================================
app.listen(port, () => {
    console.log(`✅ Servidor Backend (API) corriendo en http://localhost:${port}`);
    console.log(`   --- General ---`);
    console.log(`   Login:                     POST http://localhost:${port}/api/login`);
    console.log(`   Ver Auditoría:             GET  http://localhost:${port}/api/auditoria`);
    console.log(`   --- Alumnos ---`);
    console.log(`   Registrar Alumno:          POST http://localhost:${port}/api/alumnos`);
    console.log(`   Ver Todos Alumnos:         GET  http://localhost:${port}/api/alumnos`);
    console.log(`   Ver Un Alumno:             GET  http://localhost:${port}/api/alumnos/:matricula`);
    console.log(`   Editar Alumno:             PUT  http://localhost:${port}/api/alumnos/:matricula`);
    console.log(`   Eliminar Alumno:           DELETE http://localhost:${port}/api/alumnos/:matricula`);
    console.log(`   --- Profesores ---`);
    console.log(`   Ver Todos Profesores:      GET  http://localhost:${port}/api/profesores`);
    console.log(`   Ver Un Profesor:           GET  http://localhost:${port}/api/profesores/:cve`);
    console.log(`   Editar Profesor:           PUT  http://localhost:${port}/api/profesores/:cve`);
    console.log(`   Eliminar Profesor:         DELETE http://localhost:${port}/api/profesores/:cve`);
    console.log(`   Ver Grupos Profesor:       GET  http://localhost:${port}/api/profesores/:cve/grupos`);
    console.log(`   --- Usuarios (Seguridad) ---`);
    console.log(`   --- Alumno Vistas ---`);
    console.log(`   Ver Kardex:                GET  http://localhost:${port}/api/kardex/:matricula`);
    console.log(`   Ver Tareas:                GET  http://localhost:${port}/api/tareas/:matricula`);
})
    .on('error', (err) => {
        console.error('!!!!!!!! ERROR AL INICIAR EL SERVIDOR !!!!!!!!');
        console.error(err);
        process.exit(1);
    });





