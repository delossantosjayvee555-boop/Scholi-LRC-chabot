-- Removes the Teacher's Toolkit cloud tables and everything in them. This cannot be undone.
drop table if exists public.teacher_audit, public.teacher_shared, public.teacher_workspaces cascade;
