import { useCurrentUser } from '../context/CurrentUserContext';

// Fake login: no password, it only decides who the app acts as.
export const UserPicker = () => {
  const { users, userId, select } = useCurrentUser();
  return (
    <div className="user-picker">
      <label htmlFor="user-picker">Logged in as</label>
      <select
        id="user-picker"
        value={userId === null ? '' : String(userId)}
        onChange={(event) => select(event.target.value === '' ? null : Number(event.target.value))}
      >
        <option value="">Anonymous visitor</option>
        {users.map((user) => (
          <option key={user.id} value={user.id}>
            {user.role === 'admin' ? `${user.name} (PM)` : user.name}
          </option>
        ))}
      </select>
    </div>
  );
};
