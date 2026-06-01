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
    const crearTareaForm = document.getElementById("crear-tarea-form");
    const tareaGrupoSelect = document.getElementById("tarea-grupo-select");
    const tareaFeedback = document.getElementById("tarea-feedback");

    if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = usuario.username;

    async function cargarGruposDropdown() {
        try {
            const response = await fetch(`http://localhost:3001/api/profesores/mi-dashboard`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (manejarErrorAutenticacion(response)) return;
            if (!response.ok) throw new Error('Error al cargar datos de grupos.');

            const data = await response.json();

            if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = data.perfil.nombre || usuario.username;

            if (tareaGrupoSelect) tareaGrupoSelect.innerHTML = '<option value="">Seleccione un grupo...</option>';
            if (data.materias && data.materias.length > 0) {
                data.materias.forEach(materia => {
                    if (tareaGrupoSelect) {
                        const option = document.createElement('option');
                        option.value = materia.cve_grupo;
                        option.textContent = `${materia.nombre_materia} (Grupo ${materia.cve_grupo})`;
                        tareaGrupoSelect.appendChild(option);
                    }
                });
            } else {
                if (tareaGrupoSelect) tareaGrupoSelect.innerHTML = '<option value="">No tiene grupos asignados</option>';
            }

        } catch (error) {
            console.error("Error al cargar grupos:", error);
            if (tareaGrupoSelect) tareaGrupoSelect.innerHTML = `<option value="">Error al cargar grupos</option>`;
        }
    }

    cargarGruposDropdown();


    if (crearTareaForm) {
        crearTareaForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            tareaFeedback.textContent = 'Creando tarea...';
            tareaFeedback.className = 'feedback-text';

            const formData = new FormData(crearTareaForm);

            try {
                const response = await fetch('http://localhost:3001/api/profesor/crear-tarea', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`
                    },
                    body: formData
                });

                if (manejarErrorAutenticacion(response)) return;

                const result = await response.json();

                if (response.ok) {
                    tareaFeedback.textContent = result.mensaje;
                    tareaFeedback.className = 'feedback-text success';
                    crearTareaForm.reset(); 
                } else {
                    throw new Error(result.error || result.message || 'Error desconocido');
                }
            } catch (error) {
                console.error("Error al crear tarea:", error);
                tareaFeedback.textContent = error.message;
                tareaFeedback.className = 'feedback-text error';
            }
        });
    }

    const logoutButton = document.getElementById('logout-button-tarea');
    if (logoutButton) {
        logoutButton.addEventListener('click', (event) => {
            event.preventDefault();
            localStorage.removeItem('token'); localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }
});