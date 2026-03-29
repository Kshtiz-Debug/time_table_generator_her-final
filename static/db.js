// ─── SAVE CONFIGURATION TO SUPABASE ─────────────────────────
async function saveConfiguration() {
    const name = document.getElementById('configNameInput')?.value.trim();
    if (!name) {
        showToast('Please enter a configuration name.', 'error');
        return;
    }

    if (!currentUser) {
        closeSaveModal();
        openAuthModal('login');
        showToast('Please login to save configurations.', 'info');
        return;
    }

    try {
        showToast('Saving...', 'info');

        // 1. Save main configuration
        const { data: config, error: configErr } = await supabase
            .from('configurations')
            .insert({
                user_id: currentUser.id,
                name: name,
                schedule_mode: state.scheduleMode,
                num_days: state.numDays,
                num_slots: state.numSlots,
                sections_per_cluster: state.sectionsPerCluster,
            })
            .select()
            .single();

        if (configErr) throw configErr;
        const configId = config.id;

        // 2. Save departments
        if (state.departments.length > 0) {
            const { error: deptErr } = await supabase.from('departments').insert(
                state.departments
                    .filter(d => d.name.trim())
                    .map(d => ({ config_id: configId, name: d.name, sections: d.sections }))
            );
            if (deptErr) throw deptErr;
        }

        // 3. Save subjects
        if (state.subjects.length > 0) {
            const { error: subjErr } = await supabase.from('subjects').insert(
                state.subjects
                    .filter(s => s.name.trim())
                    .map(s => ({
                        config_id: configId,
                        name: s.name,
                        hours: s.hours,
                        is_lab: s.type === 'LAB',
                    }))
            );
            if (subjErr) throw subjErr;
        }

        // 4. Save teachers + their subjects
        for (const t of state.teachers.filter(t => t.name.trim())) {
            const { data: teacher, error: teachErr } = await supabase
                .from('teachers')
                .insert({
                    config_id: configId,
                    name: t.name,
                    teacher_ref_id: t.id || '',
                    cluster: t.cluster || 1,
                })
                .select()
                .single();

            if (teachErr) throw teachErr;

            // Save subjects for this teacher
            const teacherSubjects = (t.subjects || []).filter(s => s.trim());
            if (teacherSubjects.length > 0) {
                const { error: tsErr } = await supabase.from('teacher_subjects').insert(
                    teacherSubjects.map(s => ({
                        teacher_id: teacher.id,
                        subject_name: s,
                    }))
                );
                if (tsErr) throw tsErr;
            }
        }

        // 5. Save rooms
        const allRooms = [
            ...(state.classrooms ? Object.entries(state.classrooms).map(([k, v]) => ({
                config_id: configId,
                name: String(k),
                type: 'Classroom',
            })) : []),
            ...(state.labs || []).filter(l => l.room_number?.trim()).map(l => ({
                config_id: configId,
                name: l.room_number,
                type: 'Lab',
            })),
        ];
        if (allRooms.length > 0) {
            const { error: roomErr } = await supabase.from('rooms').insert(allRooms);
            if (roomErr) throw roomErr;
        }

        // 6. Save constraints
        const { error: constrErr } = await supabase.from('constraints').insert({
            config_id: configId,
            avoid_teacher_clash: true,
            avoid_room_clash: true,
            fixed_lunch: true,
            lab_consecutive: false,
            enforce_first_period: state.constraints.enforceFirstPeriod ?? true,
            teacher_breaks: true,
            max_consecutive_classes: state.constraints.maxConsecutiveClasses ?? 2,
        });
        if (constrErr) throw constrErr;

        // 7. Save timetable result if exists
        if (state.results?.data) {
            const { error: resultErr } = await supabase.from('timetable_results').insert({
                config_id: configId,
                result_json: state.results.data,
            });
            if (resultErr) throw resultErr;
        }

        showToast(`"${name}" saved successfully! ✅`, 'success');
        closeSaveModal();

    } catch (err) {
        console.error('Save error:', err);
        showToast('Error saving: ' + (err.message || 'Unknown error'), 'error');
    }
}

// ─── LOAD CONFIGURATIONS FROM SUPABASE ──────────────────────
async function openLoadModal() {
    if (!currentUser) {
        openAuthModal('login');
        showToast('Please login to load configurations.', 'info');
        return;
    }

    // Remove existing
    const existing = document.getElementById('loadModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'loadModal';
    modal.className = 'modal-overlay active';
    modal.innerHTML = `
        <div class="modal-content" style="max-width: 500px;">
            <h3>📂 Load Configuration</h3>
            <p style="color: var(--text-secondary); margin-bottom: 16px; font-size: 0.9rem;">Select a saved configuration to load.</p>
            <div id="configList" style="max-height: 300px; overflow-y: auto;">
                <p style="color: var(--text-secondary); text-align: center;">Loading...</p>
            </div>
            <div class="modal-actions" style="margin-top: 16px;">
                <button class="btn btn-secondary btn-small" onclick="closeLoadModal()">Close</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    // Fetch configs
    try {
        const { data: configs, error } = await supabase
            .from('configurations')
            .select('id, name, schedule_mode, num_days, num_slots, created_at')
            .eq('user_id', currentUser.id)
            .order('created_at', { ascending: false });

        if (error) throw error;

        const listEl = document.getElementById('configList');
        if (!configs || configs.length === 0) {
            listEl.innerHTML = `<p style="color: var(--text-secondary); text-align: center;">No saved configurations yet.</p>`;
            return;
        }

        listEl.innerHTML = configs.map(c => `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px; border: 1px solid var(--border); border-radius: 8px; margin-bottom: 8px;">
                <div>
                    <div style="font-weight: 600;">${escapeHtml(c.name)}</div>
                    <div style="font-size: 0.75rem; color: var(--text-secondary);">
                        ${c.schedule_mode} · ${c.num_days} days · ${c.num_slots} slots · 
                        ${new Date(c.created_at).toLocaleDateString()}
                    </div>
                </div>
                <div style="display: flex; gap: 6px;">
                    <button class="btn btn-primary btn-small" onclick="loadConfiguration('${c.id}')">Load</button>
                    <button class="btn btn-secondary btn-small" onclick="deleteConfiguration('${c.id}', this)">🗑️</button>
                </div>
            </div>
        `).join('');

    } catch (err) {
        document.getElementById('configList').innerHTML = `<p style="color: #ef4444;">Error loading: ${err.message}</p>`;
    }
}

function closeLoadModal() {
    const modal = document.getElementById('loadModal');
    if (modal) modal.remove();
}

async function loadConfiguration(configId) {
    try {
        showToast('Loading configuration...', 'info');

        // Fetch all related data in parallel
        const [configRes, deptsRes, subjsRes, teachersRes, roomsRes, constrRes] = await Promise.all([
            supabase.from('configurations').select('*').eq('id', configId).single(),
            supabase.from('departments').select('*').eq('config_id', configId),
            supabase.from('subjects').select('*').eq('config_id', configId),
            supabase.from('teachers').select('*, teacher_subjects(subject_name)').eq('config_id', configId),
            supabase.from('rooms').select('*').eq('config_id', configId),
            supabase.from('constraints').select('*').eq('config_id', configId).single(),
        ]);

        if (configRes.error) throw configRes.error;

        const config = configRes.data;

        // Restore state
        state.scheduleMode = config.schedule_mode || 'class';
        state.numDays = config.num_days || 5;
        state.numSlots = config.num_slots || 6;
        state.sectionsPerCluster = config.sections_per_cluster || 2;

        if (deptsRes.data) {
            state.departments = deptsRes.data.map(d => ({ name: d.name, sections: d.sections }));
        }

        if (subjsRes.data) {
            state.subjects = subjsRes.data.map(s => ({
                name: s.name,
                hours: s.hours,
                type: s.is_lab ? 'LAB' : 'THEORY',
                lab_duration: 2,
            }));
        }

        if (teachersRes.data) {
            state.teachers = teachersRes.data.map(t => ({
                id: t.teacher_ref_id || '',
                name: t.name,
                cluster: t.cluster || 1,
                max_consecutive_classes: 2,
                availabilityText: '',
                subjects: (t.teacher_subjects || []).map(ts => ts.subject_name),
            }));
        }

        if (roomsRes.data) {
            state.labs = roomsRes.data
                .filter(r => r.type === 'Lab')
                .map((r, i) => ({ lab_id: `LAB-${i + 1}`, lab_name: r.name, room_number: r.name }));
        }

        if (constrRes.data) {
            state.constraints = {
                enforceFirstPeriod: constrRes.data.enforce_first_period ?? true,
                maxConsecutiveClasses: constrRes.data.max_consecutive_classes ?? 2,
            };
        }

        // Reset to step 1
        state.currentStep = 0;
        closeLoadModal();
        renderStepper();
        renderStep();
        showToast('Configuration loaded successfully! ✅', 'success');

    } catch (err) {
        console.error('Load error:', err);
        showToast('Error loading: ' + (err.message || 'Unknown error'), 'error');
    }
}

async function deleteConfiguration(configId, btn) {
    if (!confirm('Delete this configuration? This cannot be undone.')) return;

    btn.disabled = true;
    btn.textContent = '...';

    try {
        const { error } = await supabase
            .from('configurations')
            .delete()
            .eq('id', configId);

        if (error) throw error;

        // Remove from UI
        btn.closest('div[style]').remove();
        showToast('Configuration deleted.', 'info');
    } catch (err) {
        showToast('Error deleting: ' + err.message, 'error');
        btn.disabled = false;
        btn.textContent = '🗑️';
    }
}
