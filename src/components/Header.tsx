export default function Header() {
  return (
    <header>
      <a href="/create">
        <svg
          aria-hidden="true"
          width="44"
          height="44"
          viewBox="0 0 44 44"
          fill="none"
          strokeWidth="5.5"
          strokeLinecap="round"
        >
          <path
            className="stroke-primary"
            d="m22 13 5-5a7 7 0 0 1 10 10l-7 7q-4 4-9 1"
          />
          <path stroke="#15334a" d="m22 31-5 5A7 7 0 0 1 7 26l7-7q4-4 9-1" />
        </svg>
        SecretShare
      </a>
    </header>
  );
}
