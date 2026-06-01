document.addEventListener("DOMContentLoaded", () => {

    function manejarErrorAutenticacion(response) {
        if (response.status === 401 || response.status === 403) {
            console.error("Sesión expirada. Redirigiendo al login.");
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
            return true;
        }
        if (response.status === 412) {
            console.error("Cambio de contraseña forzado.");
            window.location.href = 'cambiar-contrasena-forzado.html';
            return true;
        }
        return false;
    }

    const token = localStorage.getItem('token');
    const usuarioString = localStorage.getItem('usuario');
    if (!token || !usuarioString || JSON.parse(usuarioString).rol !== 'PROFESOR') {
        window.location.href = 'login.html'; return;
    }
    const usuario = JSON.parse(usuarioString);

    const tableBody = document.getElementById("grupos-profesor-body");
    const nombreUsuarioSpan = document.getElementById("nombre-usuario");
    const welcomeMessageH2 = document.getElementById("welcome-message");

    cargarDashboardProfesor();

    async function cargarDashboardProfesor() {
        if (!tableBody) return;
        tableBody.innerHTML = `<tr><td colspan="5" style="text-align: center;">Cargando...</td></tr>`;

        try {
            const response = await fetch(`http://localhost:3001/api/profesores/mi-dashboard`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (manejarErrorAutenticacion(response)) return;

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error || `Error en la API: ${response.statusText}`);
            }

            const data = await response.json();

            const nombreProfesor = data.perfil.nombre || usuario.username;
            if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = nombreProfesor;
            if (welcomeMessageH2) welcomeMessageH2.textContent = `Bienvenido/a, ${nombreProfesor}`;

            mostrarMaterias(data.materias);

        } catch (error) {
            console.error("Error al cargar el dashboard del profesor:", error);
            if (!error.message.includes('401') && !error.message.includes('403') && !error.message.includes('412')) {
                tableBody.innerHTML = `<tr><td colspan="5" style="color: red; text-align: center;">Error al cargar los datos. ${error.message}</td></tr>`;
            }
        }
    }

    function mostrarMaterias(materias) {
        if (!tableBody) return;
        tableBody.innerHTML = "";

        if (!Array.isArray(materias) || materias.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="5" style="text-align: center;">No tiene grupos asignados actualmente.</td></tr>`;
            return;
        }

        materias.forEach(materia => {
            const tr = document.createElement("tr");

            tr.innerHTML = `
                <td>${materia.cve_grupo}</td>
                <td>${materia.nombre_materia}</td>
                <td>${materia.nombre_carrera}</td>
                <td style="text-align: center;">${materia.total_alumnos}</td>
                <td>
                    <a href="profesor-calificar.html?cve_grupo=${materia.cve_grupo}" class="action-btn edit">
                        Calificar Alumnos
                    </a>
                </td>
            `;
            tableBody.appendChild(tr);
        });
    }

    const logoutButton = document.getElementById('logout-button-profesor');
    if (logoutButton) {
        logoutButton.addEventListener('click', (event) => {
            event.preventDefault();
            localStorage.removeItem('token'); localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }
});