# LMS Académico

Sistema de Gestión de Aprendizaje (LMS) desarrollado con Node.js, Express y MySQL, diseñado para la administración de alumnos, profesores y cursos mediante una arquitectura web segura basada en roles.

## Características principales

### Gestión Académica

- Registro de alumnos
- Registro de profesores
- Gestión de cursos
- Kardex académico
- Registro de calificaciones
- Asignación de puntajes
- Control de tareas
- Subida y descarga de archivos

### Control de Acceso

- Autenticación segura
- Control de roles
- Administrador
- Profesor
- Alumno

### Seguridad

- JWT para autenticación
- JWE para protección de información sensible
- Contraseñas cifradas con bcrypt
- Rate Limiting contra ataques de fuerza bruta
- Integración con Google reCAPTCHA
- Validación de datos de entrada
- Auditoría de acciones críticas

## Tecnologías Utilizadas

### Backend

- Node.js
- Express.js
- MySQL
- JWT
- JWE
- bcrypt
- Multer
- Express Validator
- Express Rate Limit

### Frontend

- HTML5
- CSS3
- JavaScript

## Arquitectura

Frontend (HTML/CSS/JS)
↓
Express.js API
↓
MySQL

## Roles del Sistema

### Administrador

- Gestionar alumnos
- Gestionar profesores
- Gestionar cursos
- Gestionar kardex
- Gestionar calificaciones
- Consultar auditoría

### Profesor

- Gestionar tareas
- Registrar calificaciones
- Consultar alumnos asignados

### Alumno

- Consultar tareas
- Consultar calificaciones
- Descargar materiales

## Capturas


### Inicio de Sesión

![Login](screenshots/login.png)

### Panel de Administrador

![Administrador](screenshots/admin-dashboard.png)

### Panel de Alumno

![Alumno](screenshots/alumno-dashboard.png)

### Panel de Profesor

![Profesor](screenshots/profesor-dashboard.png)

### Gestión de Kardex

![Kardex](screenshots/kardex.png)

### Gestión de Calificaciones

![Calificaciones](screenshots/calificaciones.png)

### Calificación de Tareas

![Calificación de Tareas](screenshots/calificacion-tarea.png)

### Auditoría del Sistema

![Auditoria](screenshots/auditoria.png)

## Instalación

```bash
git clone URL_DEL_REPOSITORIO

cd backend

npm install
```

Crear archivo `.env`

```env
JWT_SECRET=
JWE_SECRET_HEX=

DB_HOST=
DB_USER=
DB_PASSWORD=
DB_NAME=
```

Iniciar servidor:

```bash
npm start
```

## Autor

Daniel Hernández Castillo

Proyecto desarrollado con fines académicos y de aprendizaje en desarrollo web seguro.