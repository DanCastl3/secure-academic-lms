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
    if (!token || !usuarioString || JSON.parse(usuarioString).rol !== 'ADMIN') { window.location.href = 'login.html'; return; }
    const usuario = JSON.parse(usuarioString);
    const nombreUsuarioSpan = document.getElementById("nombre-usuario");
    if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = usuario.username;

    const tableBody = document.getElementById("profesores-table-body");

    
    cargarProfesores();

    async function cargarProfesores() {
        if (!tableBody) return;
        tableBody.innerHTML = `<tr><td colspan="5" style="text-align: center;">Cargando profesores...</td></tr>`;

        try {
            const response = await fetch(`http://localhost:3001/api/profesores`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (manejarErrorAutenticacion(response)) return;

            if (!response.ok) throw new Error(`Error API: ${response.statusText}`);
            const profesores = await response.json();
            mostrarProfesores(profesores);
        } catch (error) {
            console.error("Error al cargar profesores:", error);
            if (!error.message.includes('401') && !error.message.includes('403') && !error.message.includes('412')) {
                tableBody.innerHTML = `<tr><td colspan="5" style="color: red; text-align: center;">Error al cargar profesores.</td></tr>`;
            }
        }
    }

    function mostrarProfesores(profesores) {
        if (!tableBody) return;
        tableBody.innerHTML = "";
        if (profesores.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="5" style="text-align: center;">No hay profesores registrados.</td></tr>`;
            return;
        }
        profesores.forEach(profesor => {
            const tr = document.createElement("tr");
            const nombreCompleto = `${profesor.ape_pat} ${profesor.ape_mat || ''} ${profesor.nombre}`;

         
            tr.innerHTML = `
                <td><a href="admin-ver-profesor-detalle.html?cve=${profesor.cve_profesor}" class="detail-link">${profesor.cve_profesor}</a></td>
                <td>${nombreCompleto.trim()}</td>
                <td>${profesor.email || 'N/A'}</td>
                <td>${profesor.nombre_dependencia || 'N/A'}</td>
                <td>
                    <button class="action-btn edit" data-cve="${profesor.cve_profesor}">Editar</button>
                    <button class="action-btn delete" data-cve="${profesor.cve_profesor}">Eliminar</button>
                </td>
            `;
            tableBody.appendChild(tr);
        });
        addEventListenersToProfesorButtons();
    }

    function addEventListenersToProfesorButtons() {
        const deleteButtons = document.querySelectorAll('#profesores-table-body .action-btn.delete');
        const editButtons = document.querySelectorAll('#profesores-table-body .action-btn.edit');
       
        deleteButtons.forEach(button => {
            button.addEventListener('click', async (event) => {
                const cveProfesor = event.target.dataset.cve;
                if (!confirm(`¿Eliminar profesor ${cveProfesor}?`)) return;
                try {
                    const response = await fetch(`http://localhost:3001/api/profesores/${cveProfesor}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
                    if (manejarErrorAutenticacion(response)) return;
                    const result = await response.json();
                    if (response.ok) { alert(result.mensaje || 'Profesor eliminado.'); event.target.closest('tr').remove(); } else { alert(`Error: ${result.error || 'Error desconocido'}`); }
                } catch (error) { console.error('Error red:', error); alert('Error conexión.'); }
            });
        });

        editButtons.forEach(button => {
            button.addEventListener('click', (event) => {
                const cveProfesor = event.target.dataset.cve;
                window.location.href = `admin-editar-profesor.html?cve=${cveProfesor}`;
            });
        });

    }

    
    const logoutButton = document.getElementById('logout-button-admin');
    if (logoutButton) {
        logoutButton.addEventListener('click', (event) => {
            event.preventDefault(); localStorage.removeItem('token'); localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }
});