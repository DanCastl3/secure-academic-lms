
document.addEventListener("DOMContentLoaded", () => {

    function manejarErrorAutenticacion(response) {
        if (response.status === 401 || response.status === 403) {
            console.error("Sesión expirada o inválida. Redirigiendo al login.");
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
            return true;
        }
        if (response.status === 412) {
            console.error("Cambio de contraseña forzado. Redirigiendo a pantalla de cambio.");
            window.location.href = 'cambiar-contrasena-forzado.html';
            return true;
        }
        return false;
    }

    const token = localStorage.getItem('token');
    const usuarioString = localStorage.getItem('usuario');
    if (!token || !usuarioString || JSON.parse(usuarioString).rol !== 'ALUMNO') {
        window.location.href = 'login.html';
        return;
    }
    const usuario = JSON.parse(usuarioString);

    const nombreUsuarioSpan = document.getElementById("nombre-usuario");
    const bienvenidaH2 = document.querySelector(".welcome-banner h2");
    const matriculaSpan = document.getElementById("matricula-perfil");
    const carreraSpan = document.getElementById("carrera-perfil");
    const promedioSpan = document.getElementById("promedio-general");
    const creditosSpan = document.getElementById("creditos-acumulados");
    const tareasPendientesSpan = document.getElementById("count-pendientes");
    const listaTareasUL = document.getElementById("lista-tareas");


    if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = usuario.username || 'Alumno';
    if (bienvenidaH2) bienvenidaH2.textContent = `Bienvenido/a, ${usuario.username || 'Alumno'}`;
    if (matriculaSpan) matriculaSpan.textContent = usuario.cve_relacionada;

    if (!usuario.cve_relacionada) {
        console.error("Error: No se encontró la matrícula del alumno.");
    } else {
        cargarDashboardWidgets();
        cargarTareas(usuario.cve_relacionada);
    }

    
    async function cargarDashboardWidgets() {
        try {
            const response = await fetch(`http://localhost:3001/api/alumnos/mi-dashboard`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (manejarErrorAutenticacion(response)) return;
            if (!response.ok) throw new Error('Error en API de Dashboard');

            const data = await response.json();

            if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = data.perfil.nombres;
            if (bienvenidaH2) bienvenidaH2.textContent = `Bienvenido/a, ${data.perfil.nombres}`;
            if (carreraSpan) carreraSpan.textContent = data.perfil.nombre_carrera;

            if (promedioSpan) promedioSpan.textContent = data.promedio_general;
            if (creditosSpan) creditosSpan.textContent = data.creditos_acumulados;

        } catch (error) {
            console.error("Error al cargar widgets del dashboard:", error);
            if (promedioSpan) promedioSpan.textContent = "Error";
            if (creditosSpan) creditosSpan.textContent = "Error";
        }
    }



    async function cargarTareas(matricula) {
        if (!listaTareasUL) return;
        listaTareasUL.innerHTML = `<li style="text-align: center;">Cargando tareas...</li>`;

        try {
            const response = await fetch(`http://localhost:3001/api/tareas/${matricula}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (manejarErrorAutenticacion(response)) return;
            if (!response.ok) throw new Error('Error en API de Tareas');

            const tareas = await response.json();
            mostrarTareas(tareas);

        } catch (error) {
            console.error("Error al cargar las tareas:", error);
            if (listaTareasUL) listaTareasUL.innerHTML = `<li style="color: red; text-align: center;">Error al conectar con el servidor.</li>`;
        }
    }

  
    function mostrarTareas(tareas) {
        if (!listaTareasUL) return;
        listaTareasUL.innerHTML = "";

        if (!Array.isArray(tareas)) {
            console.error("Respuesta inesperada de tareas:", tareas);
            listaTareasUL.innerHTML = `<li style="color: red; text-align: center;">Error: Datos de tareas inválidos.</li>`;
            return;
        }

      
        const tareasPendientes = tareas.filter(t => t.estado === 'Pendiente').length;

        if (tareasPendientesSpan) {
            tareasPendientesSpan.textContent = tareasPendientes;
        }

        if (tareas.length === 0) {
            listaTareasUL.innerHTML = `<li style="text-align: center; color: #555;">No tienes tareas asignadas.</li>`;
            return;
        }

        tareas.forEach(tarea => {
            const li = document.createElement("li");
            const estadoClase = `estado-${(tarea.estado || '').toLowerCase()}`;
            const fechaLimite = tarea.fecha_limite ? new Date(tarea.fecha_limite).toLocaleString('es-ES') : 'N/A';

            const link = document.createElement('a');
            link.href = `alumno-ver-tarea.html?id_tarea=${tarea.id_tarea}`;
            link.classList.add('task-link');

            link.innerHTML = `
                <div>
                    <h3>${tarea.titulo ?? 'Sin Título'}</h3>
                    <p>Materia: ${tarea.materia ?? 'N/A'}</p> 
                    <p>Fecha Límite: ${fechaLimite}</p>
                </div>
                <span class="${estadoClase}">${tarea.estado ?? 'Desconocido'}</span>
            `;

            li.appendChild(link);
            listaTareasUL.appendChild(li);
        });
    }

    const logoutBtn = document.getElementById('logout-button-index');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (event) => {
            event?.preventDefault();
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }
});