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
    if (!token || !usuarioString || JSON.parse(usuarioString).rol !== 'PROFESOR') {
        window.location.href = 'login.html'; return;
    }
    const usuario = JSON.parse(usuarioString);

    const nombreUsuarioSpan = document.getElementById("nombre-usuario");
    const tareasTbody = document.getElementById("tareas-tbody");

    if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = usuario.username;

    async function cargarTareasCreadas() {
        if (!tareasTbody) return;
        tareasTbody.innerHTML = `<tr><td colspan="4" style="text-align: center;">Cargando tareas...</td></tr>`;

        try {
            const response = await fetch(`http://localhost:3001/api/profesor/mis-tareas`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (manejarErrorAutenticacion(response)) return;
            if (!response.ok) throw new Error('Error al cargar la lista de tareas.');

            const tareas = await response.json();

            tareasTbody.innerHTML = '';
            if (tareas.length === 0) {
                tareasTbody.innerHTML = `<tr><td colspan="4" style="text-align: center;">No has creado ninguna tarea.</td></tr>`;
                return;
            }

            tareas.forEach(tarea => {
                const tr = document.createElement('tr');
                const fechaLimite = new Date(tarea.fecha_limite).toLocaleString('es-ES');

                tr.innerHTML = `
                    <td>${tarea.titulo}</td>
                    <td>${tarea.nombre_materia} (Gpo: ${tarea.cve_grupo})</td>
                    <td>${fechaLimite}</td>
                    <td>
                        <a href="profesor-calificar-tarea.html?id_tarea=${tarea.id_tarea}" class="action-btn edit">                        
                            Calificar Entregas
                        </a>
                    </td>
                `;
                tareasTbody.appendChild(tr);
            });

        } catch (error) {
            console.error("Error al cargar tareas:", error);
            tareasTbody.innerHTML = `<tr><td colspan="4" style="color: red; text-align: center;">${error.message}</td></tr>`;
        }
    }

    cargarTareasCreadas();

    const logoutButton = document.getElementById('logout-button-ver-tareas');
    if (logoutButton) {
        logoutButton.addEventListener('click', (event) => {
            event.preventDefault();
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }
});