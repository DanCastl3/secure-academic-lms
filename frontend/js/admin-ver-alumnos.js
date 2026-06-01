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

    function showFeedbackModal(title, message, isError = false, onCloseCallback = null) {
        const modal = document.createElement('div');
        modal.id = 'feedback-modal';
        modal.style.cssText = `
            position: fixed; z-index: 10000; left: 0; top: 0; width: 100%; height: 100%;
            overflow: auto; background-color: rgba(0,0,0,0.6); display: flex;
            align-items: center; justify-content: center;
            font-family: 'Roboto', sans-serif;
        `;
        const titleColor = isError ? '#D9534F' : '#0078ff';
        modal.innerHTML = `
            <div style="background-color: #fff; border-radius: 12px; padding: 25px 30px; width: 400px; max-width: 90%; text-align: center; box-shadow: 0 5px 15px rgba(0,0,0,0.3); animation: popUp 0.3s ease forwards;">
                <h2 style="margin-top: 10px; color: ${titleColor}; font-weight: 700;">${title}</h2>
                <p style="font-size: 16px; color: #555; line-height: 1.6;">${message}</p>
                <button id="close-feedback-modal" style="background-color: ${titleColor}; color: white; border: none; padding: 12px 20px; border-radius: 5px; cursor: pointer; font-size: 16px; width: 100%; font-weight: bold; margin-top: 20px;">
                    Cerrar
                </button>
            </div>
            <style>
                @keyframes popUp { 
                    from { transform: scale(0.8); opacity: 0; } 
                    to { transform: scale(1); opacity: 1; } 
                }
            </style>
        `;
        document.body.appendChild(modal);
        const closeModal = () => {
            modal.remove();
            if (onCloseCallback) onCloseCallback();
        };
        document.getElementById('close-feedback-modal').onclick = closeModal;
    }

    const token = localStorage.getItem('token');
    const usuarioString = localStorage.getItem('usuario');
    if (!token || !usuarioString || JSON.parse(usuarioString).rol !== 'ADMIN') {
        window.location.href = 'login.html'; return;
    }
    const usuario = JSON.parse(usuarioString);
    if (document.getElementById("nombre-usuario")) {
        document.getElementById("nombre-usuario").textContent = usuario.username;
    }

    const tableBody = document.getElementById("alumnos-table-body");

    cargarAlumnos();

    async function cargarAlumnos() {
        if (!tableBody) return;
        tableBody.innerHTML = `<tr><td colspan="5" style="text-align: center;">Cargando alumnos...</td></tr>`;
        try {
            const response = await fetch(`http://localhost:3001/api/alumnos`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (manejarErrorAutenticacion(response)) return;
            if (!response.ok) throw new Error(`Error API: ${response.statusText}`);
            const alumnos = await response.json();
            mostrarAlumnos(alumnos);
        } catch (error) {
            console.error("Error al cargar alumnos:", error);
            if (!error.message.includes('401') && !error.message.includes('403') && !error.message.includes('412')) {
                tableBody.innerHTML = `<tr><td colspan="5" style="color: red; text-align: center;">Error al cargar alumnos.</td></tr>`;
            }
        }
    }

    function mostrarAlumnos(alumnos) {
        if (!tableBody) return;
        tableBody.innerHTML = "";
        if (alumnos.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="5" style="text-align: center;">No hay alumnos registrados.</td></tr>`;
            return;
        }
        alumnos.forEach(alumno => {
            const tr = document.createElement("tr");
            const nombreCompleto = `${alumno.ape_pat} ${alumno.ape_mat || ''} ${alumno.nombres}`;
            tr.innerHTML = `
                <td><a href="admin-ver-alumno-detalle.html?matricula=${alumno.matricula}" class="detail-link">${alumno.matricula}</a></td>
                <td>${nombreCompleto.trim()}</td>
                <td>${alumno.email || 'N/A'}</td>
                <td>${alumno.nombre_carrera || 'N/A'}</td>
                <td>
                    <button class="action-btn edit" data-matricula="${alumno.matricula}">Editar</button>
                    <button class="action-btn delete" data-matricula="${alumno.matricula}">Eliminar</button>
                </td>
            `;
            tableBody.appendChild(tr);
        });
        addEventListenersToAlumnoButtons();
    }

    function addEventListenersToAlumnoButtons() {
        const deleteButtons = document.querySelectorAll('#alumnos-table-body .action-btn.delete');
        const editButtons = document.querySelectorAll('#alumnos-table-body .action-btn.edit');

        deleteButtons.forEach(button => {
            button.addEventListener('click', async (event) => {
                const matricula = event.target.dataset.matricula;
                if (!confirm(`¿Estás seguro de eliminar al alumno ${matricula}? Esta acción es irreversible.`)) return;

                try {
                    const response = await fetch(`http://localhost:3001/api/alumnos/${matricula}`, {
                        method: 'DELETE',
                        headers: { 'Authorization': `Bearer ${token}` }
                    });

                    if (manejarErrorAutenticacion(response)) return;

                    const result = await response.json();

                    if (response.ok) {
                        showFeedbackModal('¡Éxito!', result.mensaje || 'Alumno eliminado.');
                        event.target.closest('tr').remove(); 
                    } else {
                        showFeedbackModal('Error', `Error: ${result.error || 'Error desconocido'}`, true);
                    }
                } catch (error) {
                    console.error('Error red:', error);
                    showFeedbackModal('Error de Conexión', 'Error conexión.', true);
                }
            });
        });

        editButtons.forEach(button => {
            button.addEventListener('click', (event) => {
                const matricula = event.target.dataset.matricula;
                window.location.href = `admin-editar-alumno.html?matricula=${matricula}`;
            });
        });
    }

    const logoutButton = document.getElementById('logout-button-admin');
    if (logoutButton) {
        logoutButton.addEventListener('click', (event) => {
            event.preventDefault();
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }
});